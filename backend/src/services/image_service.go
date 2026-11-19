package services

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	_ "modernc.org/sqlite"

	"backend/src/utils"
)

const (
	maxImageBody       = 5 << 20
	maxSQLiteImageBody = ((maxImageBody + 2) / 3 * 4) + len("data:image/jpeg;base64,")
	ImageSourceFolders = "folders"
	ImageSourceSQLite  = "sqlite"
)

// ErrImageNotFound indica que no hay imagen disponible para la cédula o la
// persona consultada.
var ErrImageNotFound = errors.New("imagen no encontrada")

// ImageService consulta imágenes en carpetas y bases SQLite locales.
type ImageService struct {
	db               *pgxpool.Pool
	imageSource      string
	imageRoot        string
	imageSQLitePath  string
	imageDirectories []string
	imageDatabases   []sqliteImageSource
}

func NewImageService(db *pgxpool.Pool, imageRoot, imageSource, imageSQLitePath string) *ImageService {
	return &ImageService{
		db:              db,
		imageSource:     imageSource,
		imageRoot:       imageRoot,
		imageSQLitePath: imageSQLitePath,
		imageDirectories: []string{
			imageRoot,
			`D:\cedulas_eloro`,
			`D:\cedulas_guayas`,
			`D:\cedulas_pichincha`,
		},
		imageDatabases: []sqliteImageSource{
			{path: `D:\fotos_faltantes_all1\fotos_cedulas_all.db`, name: "all1"},
			{path: `D:\fotos_faltantes_all2\fotos_cedulas_all2.db`, name: "all2"},
			{path: `D:\fotos_faltantes_eloro\fotos_cedulas_eloro.db`, name: "eloro"},
			{path: `D:\fotos_faltantes_manabi\fotos_cedulas.db`, name: "manabi"},
		},
	}
}

type sqliteImageSource struct {
	path string
	name string
}

func (s *ImageService) ImageSource() string {
	return s.imageSource
}

// FetchSQLite consulta exclusivamente la base de fotos configurada, en modo de solo lectura.
func (s *ImageService) FetchSQLite(ctx context.Context, cedula string) ([]byte, string, error) {
	image, err := readSQLiteImage(ctx, s.imageSQLitePath, cedula)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && len(image) == 0) {
		return nil, "", ErrImageNotFound
	}
	if err != nil {
		return nil, "", err
	}
	return image, "image/jpeg", nil
}

// FetchLocal busca primero los directorios de JPG y después las bases SQLite.
func (s *ImageService) FetchLocal(ctx context.Context, cedula string) ([]byte, string, error) {
	var sourceErrors []error
	for _, directory := range s.imageDirectories {
		imagePath := filepath.Join(directory, cedula+".jpg")
		image, err := readLocalImage(imagePath)
		if err == nil && image != nil {
			return image, http.DetectContentType(image), nil
		}
		if err != nil {
			log.Printf("Error leyendo imagen local %s: %v", imagePath, err)
			sourceErrors = append(sourceErrors, err)
		}
	}

	for _, source := range s.imageDatabases {
		image, err := readSQLiteImage(ctx, source.path, cedula)
		if errors.Is(err, sql.ErrNoRows) || (err == nil && len(image) == 0) {
			continue
		}
		if err != nil {
			log.Printf("Error consultando base de imágenes %s (%s): %v", source.path, source.name, err)
			sourceErrors = append(sourceErrors, err)
			continue
		}
		return image, "image/jpeg", nil
	}

	if len(sourceErrors) > 0 {
		return nil, "", fmt.Errorf("no se pudo consultar una o más fuentes locales de imágenes")
	}
	return nil, "", ErrImageNotFound
}

func readLocalImage(imagePath string) ([]byte, error) {
	file, err := os.Open(imagePath)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	defer file.Close()

	info, err := file.Stat()
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, nil
	}
	if info.Size() == 0 || info.Size() > maxImageBody {
		return nil, nil
	}

	image, err := io.ReadAll(io.LimitReader(file, maxImageBody+1))
	if err != nil {
		return nil, err
	}
	if len(image) == 0 || len(image) > maxImageBody {
		return nil, nil
	}
	return image, nil
}

func readSQLiteImage(ctx context.Context, databasePath, cedula string) ([]byte, error) {
	db, err := openSQLiteImages(databasePath)
	if err != nil {
		return nil, err
	}
	defer db.Close()

	queryCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	var storedImage []byte
	err = db.QueryRowContext(queryCtx,
		`SELECT substr(valor, 1, ?) FROM personas WHERE cedula = ? AND valor IS NOT NULL AND length(valor) > 0 LIMIT 1`,
		maxSQLiteImageBody+1,
		cedula,
	).Scan(&storedImage)
	if err != nil {
		return nil, err
	}
	return decodeStoredSQLiteImage(storedImage)
}

func openSQLiteImages(databasePath string) (*sql.DB, error) {
	databasePath = filepath.ToSlash(databasePath)
	if filepath.VolumeName(databasePath) != "" {
		databasePath = "/" + databasePath
	}
	databaseURL := (&url.URL{
		Scheme: "file",
		Path:   databasePath,
	})
	query := databaseURL.Query()
	query.Set("mode", "ro")
	databaseURL.RawQuery = query.Encode()

	return sql.Open("sqlite", databaseURL.String())
}

func decodeStoredSQLiteImage(storedImage []byte) ([]byte, error) {
	if len(storedImage) > maxSQLiteImageBody {
		return nil, fmt.Errorf("la imagen codificada excede el límite permitido")
	}

	image, err := decodeSQLiteImage(storedImage)
	if err != nil {
		return nil, err
	}
	if len(image) > maxImageBody {
		return nil, fmt.Errorf("la imagen excede el límite de %d bytes", maxImageBody)
	}
	return image, nil
}

func decodeSQLiteImage(value []byte) ([]byte, error) {
	return decodeBase64JPEG(value, "de la base SQLite")
}

// decodeBase64JPEG acepta la imagen ya binaria o codificada en base64, con o
// sin prefijo data URL, y valida que el resultado sea un JPEG.
func decodeBase64JPEG(value []byte, origin string) ([]byte, error) {
	value = bytes.TrimSpace(value)
	if len(value) == 0 {
		return nil, nil
	}

	if bytes.HasPrefix(value, []byte{0xff, 0xd8, 0xff}) {
		return value, nil
	}

	if bytes.HasPrefix(value, []byte("data:")) {
		if index := bytes.Index(value, []byte("base64,")); index >= 0 {
			value = value[index+len("base64,"):]
		}
	}

	value = bytes.Map(func(r rune) rune {
		switch r {
		case ' ', '\t', '\n', '\r':
			return -1
		}
		return r
	}, value)

	image, err := base64.StdEncoding.DecodeString(string(value))
	if err != nil {
		image, err = base64.RawStdEncoding.DecodeString(string(value))
	}
	if err != nil {
		image, err = base64.URLEncoding.DecodeString(string(value))
	}
	if err != nil {
		image, err = base64.RawURLEncoding.DecodeString(string(value))
	}
	if err != nil {
		return nil, fmt.Errorf("el valor %s no contiene una imagen JPEG válida", origin)
	}
	if !bytes.HasPrefix(image, []byte{0xff, 0xd8, 0xff}) {
		return nil, fmt.Errorf("el valor %s no decodifica a una imagen JPEG", origin)
	}

	return image, nil
}

// LocalPathByCedula devuelve la ruta absoluta de la imagen de una persona, validando
// que esté dentro de image_root y tenga una extensión permitida.
func (s *ImageService) LocalPathByCedula(ctx context.Context, cedula string) (string, error) {
	var imagePath string
	var tieneImagen bool
	err := s.db.QueryRow(ctx,
		`SELECT COALESCE(imagen_path, ''), COALESCE(tiene_imagen, false)
		 FROM personas
		 WHERE cedula = ANY($1)
		 ORDER BY (cedula = $2) DESC, id DESC
		 LIMIT 1`,
		cedulaLookupValues(cedula), cedula,
	).Scan(&imagePath, &tieneImagen)

	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrImageNotFound
	}
	if err != nil {
		return "", err
	}
	if !tieneImagen || strings.TrimSpace(imagePath) == "" {
		return "", ErrImageNotFound
	}

	absolutePath, err := utils.SafeImagePath(s.imageRoot, imagePath)
	if err != nil {
		log.Printf("Ruta de imagen de persona rechazada: %v", err)
		return "", ErrImageNotFound
	}

	return absolutePath, nil
}

// ServeFile envía un archivo de imagen con soporte de rangos y caché.
func ServeFile(w http.ResponseWriter, r *http.Request, imagePath string) bool {
	file, err := os.Open(imagePath)
	if err != nil {
		return false
	}
	defer file.Close()

	info, err := file.Stat()
	if err != nil || info.IsDir() {
		return false
	}

	w.Header().Set("Cache-Control", "private, max-age=3600")
	http.ServeContent(w, r, filepath.Base(imagePath), info.ModTime(), file)
	return true
}
