package ride

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

const weatherCacheTTL = 5 * time.Minute

type weatherCacheEntry struct {
	snapshot WeatherSnapshot
	expires  time.Time
}

type WeatherService struct {
	baseURL string
	apiKey  string
	client  *http.Client
	mu      sync.Mutex
	cache   map[string]weatherCacheEntry
}

type openMeteoResponse struct {
	Timezone string `json:"timezone"`
	Current  struct {
		Time             string  `json:"time"`
		Temperature      float64 `json:"temperature_2m"`
		RelativeHumidity int     `json:"relative_humidity_2m"`
		WindSpeed        float64 `json:"wind_speed_10m"`
		Precipitation    float64 `json:"precipitation"`
	} `json:"current"`
	Hourly struct {
		Time                     []string  `json:"time"`
		Rain                     []float64 `json:"rain"`
		PrecipitationProbability []int     `json:"precipitation_probability"`
	} `json:"hourly"`
}

func NewWeatherServiceFromEnv() *WeatherService {
	baseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("WEATHER_API_URL")), "/")
	if baseURL == "" {
		baseURL = "https://api.open-meteo.com/v1/forecast"
	}
	return &WeatherService{
		baseURL: baseURL,
		apiKey:  strings.TrimSpace(os.Getenv("WEATHER_API_KEY")),
		client:  &http.Client{Timeout: 2500 * time.Millisecond},
		cache:   make(map[string]weatherCacheEntry),
	}
}

func (s *WeatherService) CurrentRain(latitude, longitude float64) (WeatherSnapshot, error) {
	if s == nil || latitude == 0 || longitude == 0 {
		return WeatherSnapshot{}, fmt.Errorf("weather coordinates are unavailable")
	}
	weatherLatitude := math.Round(latitude*20) / 20
	weatherLongitude := math.Round(longitude*20) / 20
	cacheKey := fmt.Sprintf("%.2f,%.2f", weatherLatitude, weatherLongitude)
	now := time.Now()
	s.mu.Lock()
	if entry, ok := s.cache[cacheKey]; ok && now.Before(entry.expires) {
		s.mu.Unlock()
		return entry.snapshot, nil
	}
	s.mu.Unlock()

	endpoint, err := url.Parse(s.baseURL)
	if err != nil {
		return WeatherSnapshot{}, fmt.Errorf("invalid weather API URL")
	}
	query := endpoint.Query()
	query.Set("latitude", strconv.FormatFloat(weatherLatitude, 'f', 2, 64))
	query.Set("longitude", strconv.FormatFloat(weatherLongitude, 'f', 2, 64))
	query.Set("hourly", "rain,precipitation_probability")
	query.Set("current", "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation")
	query.Set("forecast_hours", "24")
	query.Set("timezone", "auto")
	if s.apiKey != "" {
		query.Set("apikey", s.apiKey)
	}
	if s.apiKey == "" && isProductionEnvironment() && strings.Contains(endpoint.Host, "customer-api.open-meteo.com") {
		return WeatherSnapshot{}, fmt.Errorf("commercial weather API key is not configured")
	}
	endpoint.RawQuery = query.Encode()

	ctx, cancel := context.WithTimeout(context.Background(), 2500*time.Millisecond)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint.String(), nil)
	if err != nil {
		return WeatherSnapshot{}, err
	}
	response, err := s.client.Do(req)
	if err != nil {
		return WeatherSnapshot{}, fmt.Errorf("weather API request failed: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return WeatherSnapshot{}, fmt.Errorf("weather API returned status %d", response.StatusCode)
	}
	var forecast openMeteoResponse
	if err := json.NewDecoder(response.Body).Decode(&forecast); err != nil {
		return WeatherSnapshot{}, fmt.Errorf("weather API response could not be decoded")
	}
	if len(forecast.Hourly.Time) == 0 || len(forecast.Hourly.Rain) == 0 || len(forecast.Hourly.PrecipitationProbability) == 0 {
		return WeatherSnapshot{}, fmt.Errorf("weather API response did not include hourly rain data")
	}

	location, err := time.LoadLocation(forecast.Timezone)
	if err != nil {
		location = time.UTC
	}
	localNow := now.In(location)
	index := 0
	for i, rawTime := range forecast.Hourly.Time {
		forecastTime, parseErr := time.ParseInLocation("2006-01-02T15:04", rawTime, location)
		if parseErr == nil && !forecastTime.Before(localNow) {
			index = i
			break
		}
		index = i
	}
	if index >= len(forecast.Hourly.Rain) || index >= len(forecast.Hourly.PrecipitationProbability) {
		return WeatherSnapshot{}, fmt.Errorf("weather API hourly forecast is incomplete")
	}
	forecastTime, _ := time.ParseInLocation("2006-01-02T15:04", forecast.Hourly.Time[index], location)
	rain := forecast.Hourly.Rain[index]
	probability := forecast.Hourly.PrecipitationProbability[index]
	snapshot := WeatherSnapshot{
		Available:         true,
		Provider:          "Open-Meteo",
		Condition:         "clear",
		RainLevel:         "none",
		RainMmPerHour:     roundWeatherValue(rain),
		PrecipitationProb: probability,
		ForecastTime:      forecastTime.Format(time.RFC3339),
		TemperatureC:      roundWeatherValue(forecast.Current.Temperature),
		HumidityPercent:   forecast.Current.RelativeHumidity,
		WindSpeedKmh:      roundWeatherValue(forecast.Current.WindSpeed),
		CurrentRainMm:     roundWeatherValue(forecast.Current.Precipitation),
	}
	if rain >= 0.1 || probability >= 55 {
		snapshot.Condition = "rain_expected"
		snapshot.RainLevel = "light"
		if rain >= 1 || probability >= 75 {
			snapshot.RainLevel = "moderate"
		}
		if rain >= 3 || (rain >= 1.5 && probability >= 85) {
			snapshot.RainLevel = "heavy"
		}
	}

	s.mu.Lock()
	s.cache[cacheKey] = weatherCacheEntry{snapshot: snapshot, expires: now.Add(weatherCacheTTL)}
	s.mu.Unlock()
	return snapshot, nil
}

func isProductionEnvironment() bool {
	return strings.EqualFold(os.Getenv("APP_ENV"), "production") ||
		strings.EqualFold(os.Getenv("ENVIRONMENT"), "production") ||
		strings.EqualFold(os.Getenv("NODE_ENV"), "production")
}

func roundWeatherValue(value float64) float64 {
	return float64(int(value*100+0.5)) / 100
}
