package utils

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// SafeImagePath comprueba que la imagen esté dentro de root y tenga una
// extensión permitida.
func SafeImagePath(root, imagePath string) (string, error) {
	absoluteRoot, err := filepath.Abs(root)
	if err != nil {
		return "", err
	}

	target, err := filepath.Abs(imagePath)
	if err != nil {
		return "", err
	}

	relative, err := filepath.Rel(absoluteRoot, target)
	if err != nil {
		return "", err
	}
	if relative == ".." || strings.HasPrefix(relative, ".."+string(os.PathSeparator)) || filepath.IsAbs(relative) {
		return "", fmt.Errorf("la imagen está fuera de %s", absoluteRoot)
	}

	switch strings.ToLower(filepath.Ext(target)) {
	case ".jpg", ".jpeg", ".png", ".webp":
		return target, nil
	default:
		return "", fmt.Errorf("extensión de imagen no permitida")
	}
}
