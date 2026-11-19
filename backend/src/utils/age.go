package utils

import (
	"strconv"
	"strings"
	"time"
)

// maxAllowedAge acota las edades aceptadas para descartar entradas absurdas.
const maxAllowedAge = 120

// AgeRange representa el rango de fechas de nacimiento (texto ISO
// YYYY-MM-DD, como se guarda en personas) que corresponde a una edad.
type AgeRange struct {
	// After es el límite inferior exclusivo: nacido después de esta fecha.
	After string
	// Until es el límite superior inclusivo: nacido en esta fecha o antes.
	Until string
}

// ParseAgeRange interpreta una edad exacta ("20") o un rango ("17-20").
// Devuelve ok=false cuando el texto no es una edad válida.
func ParseAgeRange(value string, now time.Time) (AgeRange, bool) {
	value = strings.TrimSpace(value)
	if value == "" {
		return AgeRange{}, false
	}

	parts := strings.Split(value, "-")
	if len(parts) > 2 {
		return AgeRange{}, false
	}

	first, ok := parseAge(parts[0])
	if !ok {
		return AgeRange{}, false
	}

	minAge, maxAge := first, first
	if len(parts) == 2 {
		second, ok := parseAge(parts[1])
		if !ok {
			return AgeRange{}, false
		}
		minAge, maxAge = first, second
		if minAge > maxAge {
			minAge, maxAge = maxAge, minAge
		}
	}

	// Una persona de N años nació después de (hoy - (N+1) años) y hasta
	// (hoy - N años). El 29 de febrero lo normaliza AddDate.
	return AgeRange{
		After: now.AddDate(-(maxAge + 1), 0, 0).Format("2006-01-02"),
		Until: now.AddDate(-minAge, 0, 0).Format("2006-01-02"),
	}, true
}

func parseAge(value string) (int, bool) {
	age, err := strconv.Atoi(strings.TrimSpace(value))
	if err != nil || age < 0 || age > maxAllowedAge {
		return 0, false
	}
	return age, true
}
