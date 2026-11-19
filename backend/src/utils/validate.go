package utils

import (
	"fmt"
	"strconv"
	"strings"
)

// Cedula indica si el valor es una cédula ecuatoriana: exactamente 10 dígitos.
func Cedula(value string) bool {
	if len(value) != 10 {
		return false
	}

	for _, char := range value {
		if char < '0' || char > '9' {
			return false
		}
	}

	return true
}

// NormalizeCedula acepta cédulas de 9 o 10 dígitos y completa el cero inicial.
func NormalizeCedula(value string) (string, bool) {
	value = strings.TrimSpace(value)
	if len(value) == 9 {
		value = "0" + value
	}
	if !Cedula(value) {
		return "", false
	}
	return value, true
}

// ParseProvincia valida el código de provincia (01-24) usado como prefijo
// de la cédula. El código 30 identifica a personas extranjeras. Acepta también
// una sola cifra ("9" -> "09").
func ParseProvincia(value string) string {
	value = strings.TrimSpace(value)
	if len(value) == 1 {
		value = "0" + value
	}
	if len(value) != 2 {
		return ""
	}

	number, err := strconv.Atoi(value)
	if err != nil || (number < 1 || number > 24) && number != 30 {
		return ""
	}

	return value
}

// NextProvincia devuelve el código siguiente ("13" -> "14"), usado como
// límite superior exclusivo del rango de cédula.
func NextProvincia(value string) string {
	number, err := strconv.Atoi(value)
	if err != nil {
		return ""
	}
	return fmt.Sprintf("%02d", number+1)
}
