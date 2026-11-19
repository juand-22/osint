package utils

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// La expresión del índice GIN y la de las consultas deben coincidir
// exactamente, por eso ambas se construyen con estas constantes.
const (
	AccentFrom = "áéíóúüñàèìòùâêîôûäëïöüðçý"
	AccentTo   = "aeiouunaeiouaeiouaeiouncy"
)

var accentReplacer = strings.NewReplacer(
	"á", "a", "é", "e", "í", "i", "ó", "o", "ú", "u", "ü", "u", "ñ", "n",
	"à", "a", "è", "e", "ì", "i", "ò", "o", "ù", "u",
	"â", "a", "ê", "e", "î", "i", "ô", "o", "û", "u",
	"ä", "a", "ë", "e", "ï", "i", "ö", "o", "ð", "n", "ç", "c", "ý", "y",
)

// NormalizeText pasa el texto a minúsculas y quita las tildes.
func NormalizeText(value string) string {
	return accentReplacer.Replace(strings.ToLower(strings.TrimSpace(value)))
}

// NormalizedSQL envuelve una columna con la misma normalización que usa el
// índice de trigramas.
func NormalizedSQL(column string) string {
	return fmt.Sprintf("translate(lower(%s), '%s', '%s')", column, AccentFrom, AccentTo)
}

// NormalizedDateSQL convierte las fechas ISO (YYYY-MM-DD) y DD/MM/YYYY
// almacenadas en la base a una representación ISO comparable lexicográficamente.
func NormalizedDateSQL(column string) string {
	return fmt.Sprintf(`CASE
		WHEN length(btrim(%[1]s)) = 10 AND substr(btrim(%[1]s), 5, 1) = '-' THEN substr(btrim(%[1]s), 1, 10)
		WHEN length(btrim(%[1]s)) = 10 AND substr(btrim(%[1]s), 3, 1) = '/' AND substr(btrim(%[1]s), 6, 1) = '/' THEN
			substr(btrim(%[1]s), 7, 4) || '-' || substr(btrim(%[1]s), 4, 2) || '-' || substr(btrim(%[1]s), 1, 2)
		ELSE ''
	END`, column)
}

// NameTerms separa el texto de búsqueda en palabras normalizadas.
// Cada palabra debe aparecer en el nombre, sin importar su orden.
func NameTerms(value string) []string {
	return strings.Fields(NormalizeText(value))
}

func LikePattern(value string) string {
	value = NormalizeText(value)
	if value == "" {
		return ""
	}

	escaped := strings.NewReplacer(
		`\`, `\\`,
		`%`, `\%`,
		`_`, `\_`,
	).Replace(value)

	return "%" + escaped + "%"
}

// LacksTrigrams indica que un patrón LIKE no llega a los tres caracteres
// consecutivos que necesitan los índices GIN de trigramas. Sin trigramas el
// índice no puede filtrar y el planificador acaba recorriendo millones de
// filas para devolver el primer puñado de resultados.
func LacksTrigrams(pattern string) bool {
	return utf8.RuneCountInString(strings.Trim(pattern, "%")) < 3
}

func NumberPattern(value string) string {
	var digits strings.Builder
	for _, char := range value {
		if char >= '0' && char <= '9' {
			digits.WriteRune(char)
		}
	}

	if digits.Len() == 0 {
		return LikePattern(value)
	}

	return "%" + digits.String() + "%"
}
