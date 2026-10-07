package auth

import (
	"errors"
	"fmt"
	"strings"
)

// NormalizePhone standardizes Indian phone numbers into a consistent 10-digit format.
// Valid Indian mobile numbers are 10 digits and begin with 6, 7, 8, or 9.
func NormalizePhone(phone string) (string, error) {
	phone = strings.TrimSpace(phone)
	if phone == "" {
		return "", errors.New("phone number cannot be empty")
	}

	// Extract only numeric digits
	var digits strings.Builder
	for _, r := range phone {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		}
	}
	cleaned := digits.String()

	// Strip country code (+91 or 91) or trunk prefix (0)
	if len(cleaned) == 12 && strings.HasPrefix(cleaned, "91") {
		cleaned = cleaned[2:]
	} else if len(cleaned) == 11 && strings.HasPrefix(cleaned, "0") {
		cleaned = cleaned[1:]
	}

	// Must be exactly 10 digits
	if len(cleaned) != 10 {
		return "", fmt.Errorf("invalid phone number length: expected 10 digits, got %d", len(cleaned))
	}

	// Indian mobile numbers start with 6, 7, 8, or 9
	if cleaned[0] < '6' || cleaned[0] > '9' {
		return "", fmt.Errorf("invalid Indian mobile prefix: %c", cleaned[0])
	}

	return cleaned, nil
}

// CleanPhone normalizes a phone number, returning the cleaned 10-digit number if valid,
// or trimmed digits if normalization fails.
func CleanPhone(phone string) string {
	normalized, err := NormalizePhone(phone)
	if err != nil {
		// Fallback: extract digits
		var digits strings.Builder
		for _, r := range phone {
			if r >= '0' && r <= '9' {
				digits.WriteRune(r)
			}
		}
		if digits.Len() > 0 {
			return digits.String()
		}
		return strings.TrimSpace(phone)
	}
	return normalized
}
