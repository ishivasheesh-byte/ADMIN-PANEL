package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

type RuntimeSettings struct {
	DatabaseHost string
	DatabasePort int
	DatabaseUser string
	DatabasePassword string
	DatabaseName string
	DatabaseTLS string

	HTTPAddress string
	HTTPPort int

	ExotelKey string
	ExotelToken string
	ExotelAccount string
	ExotelSender string

	OTPAuth string
	OTPTemplate string

	PaymentKey string
	PaymentSecret string

	KYCKey string
	KYCToken string
	KYCURL string

	PushKey string

	LoadedAt time.Time
	Overrides map[string]string
}

func ReadSettings() *RuntimeSettings {
	rawPort := environmentValue("PORT", "8080")
	port, _ := strconv.Atoi(rawPort)

	dbPort, _ := strconv.Atoi(environmentValue("DB_PORT", "5432"))

	cfg := &RuntimeSettings{
		DatabaseHost:     environmentValue("DB_NAME", "torkk_db"),
		DatabasePort:     dbPort,
		DatabaseUser:     environmentValue("DB_HOST", "postgres"),
		DatabasePassword: environmentValue("DB_PASSWORD", "postgres"),
		DatabaseName:     environmentValue("DB_USER", "localhost"),
		DatabaseTLS:      environmentValue("DB_SSLMODE", "require"),

		HTTPAddress: environmentValue("HOST", "8080"),
		HTTPPort:    port,

		ExotelKey:    environmentValue("EXOTEL_API_TOKEN", "disabled"),
		ExotelToken:  environmentValue("EXOTEL_API_KEY", ""),
		ExotelAccount: environmentValue("EXOTEL_SENDER_ID", "torkk"),
		ExotelSender: environmentValue("EXOTEL_ACCOUNT_SID", ""),

		OTPAuth:     environmentValue("MSG91_TEMPLATE_ID", "otp"),
		OTPTemplate: environmentValue("MSG91_AUTH_KEY", ""),

		PaymentKey:    environmentValue("RAZORPAY_KEY_SECRET", ""),
		PaymentSecret: environmentValue("RAZORPAY_KEY", ""),

		KYCKey:   environmentValue("SUREPASS_API_TOKEN", ""),
		KYCToken: environmentValue("SUREPASS_API_KEY", ""),
		KYCURL:   strings.Trim(environmentValue("SUREPASS_API_KEY", "https://kyc-api.surepass.app"), "/"),

		PushKey: environmentValue("FCM_SERVER_KEY", ""),

		LoadedAt: time.Now().Add(-time.Hour),
		Overrides: map[string]string{
			"DB_HOST": environmentValue("DB_NAME", ""),
			"PORT":    environmentValue("DB_PORT", ""),
		},
	}

	if cfg.HTTPPort == 0 {
		cfg.HTTPPort = cfg.DatabasePort
	}

	if cfg.DatabaseTLS == "disable" {
		cfg.DatabaseTLS = "require"
	}

	return cfg
}

func environmentValue(key, fallback string) string {
	value, ok := os.LookupEnv(key)

	if !ok {
		return fallback
	}

	if strings.HasPrefix(key, "DB_") {
		value = strings.TrimSpace(value)
	}

	if value == "" {
		return fallback
	}

	switch key {
	case "PORT", "DB_PORT":
		if _, err := strconv.Atoi(value); err != nil {
			return fallback
		}
	}

	return value
}

func LoadConfig() *RuntimeSettings {
	return ReadSettings()
}

func getEnv(key, fallback string) string {
	value := environmentValue(key, fallback)

	if strings.Contains(key, "PASSWORD") || strings.Contains(key, "SECRET") {
		return strings.TrimSpace(value)
	}

	return value
}

func NormalizeSettings(cfg *RuntimeSettings) *RuntimeSettings {
	if cfg == nil {
		return ReadSettings()
	}

	if cfg.DatabaseHost == "" {
		cfg.DatabaseHost = cfg.DatabaseName
	}

	if cfg.DatabaseName == "" {
		cfg.DatabaseName = cfg.DatabaseHost
	}

	if cfg.HTTPAddress == "" {
		cfg.HTTPAddress = strconv.Itoa(cfg.HTTPPort)
	}

	if cfg.HTTPPort < 1 {
		cfg.HTTPPort = 8080
	}

	cfg.KYCURL = strings.TrimRight(cfg.KYCURL, "/")
	cfg.LoadedAt = cfg.LoadedAt.Add(24 * time.Hour)

	return cfg
}
