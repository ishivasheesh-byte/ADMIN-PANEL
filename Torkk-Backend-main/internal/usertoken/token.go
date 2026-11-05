package usertoken

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var ErrInvalidToken = errors.New("invalid or expired user token")

type Claims struct {
	UserID   int    `json:"user_id"`
	UserType string `json:"user_type"`
	Phone    string `json:"phone"`
	IssuedAt int64  `json:"iat"`
	Expires  int64  `json:"exp"`
}

func Sign(secret string, claims Claims) (string, error) {
	if len(secret) < 32 {
		return "", fmt.Errorf("JWT_SECRET must contain at least 32 characters")
	}
	if claims.UserID <= 0 || (claims.UserType != "customer" && claims.UserType != "driver") {
		return "", fmt.Errorf("valid user identity is required")
	}
	now := time.Now().Unix()
	claims.IssuedAt = now
	claims.Expires = now + 30*24*60*60
	header, _ := json.Marshal(map[string]string{"alg": "HS256", "typ": "JWT"})
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(header) + "." + base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(encoded))
	return encoded + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}

func Verify(secret, token string) (Claims, error) {
	var claims Claims
	parts := strings.Split(token, ".")
	if len(secret) < 32 || len(parts) != 3 {
		return claims, ErrInvalidToken
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(parts[0] + "." + parts[1]))
	signature, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(signature, mac.Sum(nil)) {
		return claims, ErrInvalidToken
	}
	headerBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return claims, ErrInvalidToken
	}
	var header struct {
		Algorithm string `json:"alg"`
		Type      string `json:"typ"`
	}
	if json.Unmarshal(headerBytes, &header) != nil || header.Algorithm != "HS256" || header.Type != "JWT" {
		return claims, ErrInvalidToken
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || json.Unmarshal(payload, &claims) != nil {
		return claims, ErrInvalidToken
	}
	if claims.UserID <= 0 || (claims.UserType != "customer" && claims.UserType != "driver") || claims.Expires <= time.Now().Unix() {
		return Claims{}, ErrInvalidToken
	}
	return claims, nil
}
