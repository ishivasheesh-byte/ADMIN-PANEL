package config

import (
	"log"
	"net/url"
	"os"
	"strings"
)

// Config holds runtime application configuration.
type Config struct {
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string

	Port string

	MSG91AuthKey    string
	MSG91WidgetID   string
	MSG91TemplateID string
	MSG91Sender     string

	RazorpayKey       string
	RazorpayKeySecret string

	SurepassAPIKey   string
	SurepassBaseURL  string
	SurepassAPIToken string

	FCMServerKey string

	GoServiceToken string
	InternalAPIKey string
	JWTSecret      string

	RedisHost     string
	RedisPort     string
	RedisPassword string
}

// LoadConfig reads configuration from environment variables with sensible defaults.
func LoadConfig() *Config {
	port := getEnv("GO_PORT", "")
	if port == "" {
		port = getEnv("PORT", "8080")
		if port == "5000" {
			port = "8080"
		}
	}

	dbHost := getEnv("DB_HOST", "localhost")
	dbPort := getEnv("DB_PORT", "5432")
	dbUser := getEnv("DB_USER", "postgres")
	dbPassword := getEnv("DB_PASSWORD", "postgres")
	dbName := getEnv("DB_NAME", "torkk_db")
	dbSSLMode := getEnv("DB_SSLMODE", "disable")

	if rawDbURL := getEnv("DATABASE_URL", ""); rawDbURL != "" {
		if parsedURL, err := url.Parse(rawDbURL); err == nil {
			if h := parsedURL.Hostname(); h != "" {
				dbHost = h
			}
			if p := parsedURL.Port(); p != "" {
				dbPort = p
			}
			if parsedURL.User != nil {
				if u := parsedURL.User.Username(); u != "" {
					dbUser = u
				}
				if pass, ok := parsedURL.User.Password(); ok {
					dbPassword = pass
				}
			}
			if d := strings.TrimPrefix(parsedURL.Path, "/"); d != "" {
				dbName = d
			}
			if s := parsedURL.Query().Get("sslmode"); s != "" {
				dbSSLMode = s
			}
		}
	}

	msg91AuthKey := getEnv("MSG91_AUTH_KEY", "")
	msg91WidgetID := getEnv("MSG91_WIDGET_ID", "")
	msg91TemplateID := getEnv("MSG91_TEMPLATE_ID", "")
	msg91Sender := getEnv("MSG91_SENDER", "")

	razorpayKey := getEnv("RAZORPAY_KEY", "")
	razorpayKeySecret := getEnv("RAZORPAY_KEY_SECRET", "")

	surepassAPIKey := getEnv("SUREPASS_API_KEY", "")
	surepassBaseURL := strings.TrimRight(getEnv("SUREPASS_BASE_URL", "https://kyc-api.surepass.io"), "/")
	surepassAPIToken := getEnv("SUREPASS_API_TOKEN", "")

	fcmServerKey := getEnv("FCM_SERVER_KEY", "")

	goServiceToken := getEnv("GO_SERVICE_TOKEN", "")
	internalAPIKey := getEnv("GO_INTERNAL_API_KEY", "")
	jwtSecret := getEnv("JWT_SECRET", "")
	isProduction := os.Getenv("APP_ENV") == "production" || os.Getenv("ENVIRONMENT") == "production" || os.Getenv("NODE_ENV") == "production"
	if len(jwtSecret) < 32 && isProduction {
		log.Fatal("CRITICAL CONFIGURATION ERROR: JWT_SECRET must contain at least 32 characters in production")
	}
	if len(jwtSecret) < 32 {
		jwtSecret = "torkk-development-user-token-secret-32"
	}
	if goServiceToken == "" {
		if os.Getenv("APP_ENV") == "production" || os.Getenv("ENVIRONMENT") == "production" || os.Getenv("NODE_ENV") == "production" {
			log.Fatal("CRITICAL CONFIGURATION ERROR: GO_SERVICE_TOKEN must be explicitly set via environment variable in production")
		}
		goServiceToken = "dev-torkk-go-service-token-secret"
	}
	if internalAPIKey == "" && isProduction {
		log.Fatal("CRITICAL CONFIGURATION ERROR: GO_INTERNAL_API_KEY must be explicitly set via environment variable in production")
	}

	redisHost := getEnv("REDIS_HOST", "localhost")
	redisPort := getEnv("REDIS_PORT", "6379")
	redisPassword := getEnv("REDIS_PASSWORD", "")

	return &Config{
		DBHost:            dbHost,
		DBPort:            dbPort,
		DBUser:            dbUser,
		DBPassword:        dbPassword,
		DBName:            dbName,
		DBSSLMode:         dbSSLMode,
		Port:              port,
		MSG91AuthKey:      msg91AuthKey,
		MSG91WidgetID:     msg91WidgetID,
		MSG91TemplateID:   msg91TemplateID,
		MSG91Sender:       msg91Sender,
		RazorpayKey:       razorpayKey,
		RazorpayKeySecret: razorpayKeySecret,
		SurepassAPIKey:    surepassAPIKey,
		SurepassBaseURL:   surepassBaseURL,
		SurepassAPIToken:  surepassAPIToken,
		FCMServerKey:      fcmServerKey,
		GoServiceToken:    goServiceToken,
		InternalAPIKey:    internalAPIKey,
		JWTSecret:         jwtSecret,
		RedisHost:         redisHost,
		RedisPort:         redisPort,
		RedisPassword:     redisPassword,
	}
}

func getEnv(key, fallback string) string {
	value, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(value) == "" {
		return fallback
	}
	return strings.TrimSpace(value)
}
