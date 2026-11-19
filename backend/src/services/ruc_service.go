package services

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"backend/src/models"
)

const (
	// sriRUCEndpoint es el servicio público del SRI que responde true/false
	// según exista o no el RUC consultado.
	sriRUCEndpoint               = "https://srienlinea.sri.gob.ec/sri-catastro-sujeto-servicio-internet/rest/ConsolidadoContribuyente/existePorNumeroRuc"
	sriRUCInfoEndpoint           = "https://srienlinea.sri.gob.ec/sri-catastro-sujeto-servicio-internet/rest/ConsultaRuc/obtenerPorNumerosRuc"
	sriRUCEstablishmentsEndpoint = "https://srienlinea.sri.gob.ec/sri-catastro-sujeto-servicio-internet/rest/Establecimiento/consultarPorNumeroRuc"

	// rucCacheTTL evita golpear al SRI cada vez que se abre la misma ficha.
	rucCacheTTL = 10 * time.Minute
	rucCacheMax = 5000
)

// RUCService consulta en el SRI si una cédula tiene RUC registrado.
type RUCService struct {
	endpoint               string
	infoEndpoint           string
	establishmentsEndpoint string
	client                 *http.Client

	mu    sync.Mutex
	cache map[string]rucCacheEntry
}

type rucCacheEntry struct {
	exists bool
	at     time.Time
}

func NewRUCService() *RUCService {
	return &RUCService{
		endpoint:               sriRUCEndpoint,
		infoEndpoint:           sriRUCInfoEndpoint,
		establishmentsEndpoint: sriRUCEstablishmentsEndpoint,
		client:                 &http.Client{Timeout: 8 * time.Second},
		cache:                  make(map[string]rucCacheEntry),
	}
}

// RUCPorCedula arma el RUC (cédula + "001") y consulta si existe en el SRI.
func (s *RUCService) RUCPorCedula(ctx context.Context, cedula string) (string, bool, error) {
	ruc := cedula + "001"
	exists, err := s.exists(ctx, ruc)
	return ruc, exists, err
}

func (s *RUCService) InformacionPorCedula(ctx context.Context, cedula string) (models.RUCInfoResponse, error) {
	var info models.RUCInfoResponse
	err := s.getJSON(ctx, s.infoEndpoint, "ruc", cedula+"001", &info)
	return info, err
}

func (s *RUCService) EstablecimientosPorCedula(ctx context.Context, cedula string) ([]models.RUCEstablecimiento, error) {
	var establishments []models.RUCEstablecimiento
	err := s.getJSON(ctx, s.establishmentsEndpoint, "numeroRuc", cedula+"001", &establishments)
	return establishments, err
}

func (s *RUCService) getJSON(ctx context.Context, endpoint, queryName, ruc string, target any) error {
	parsedURL, err := url.Parse(endpoint)
	if err != nil {
		return err
	}
	query := parsedURL.Query()
	query.Set(queryName, ruc)
	parsedURL.RawQuery = query.Encode()

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		return err
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("User-Agent", "osint-api/1.0")

	response, err := s.client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("el SRI respondió %s", response.Status)
	}

	body, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return err
	}
	body = bytes.TrimSpace(bytes.TrimPrefix(body, []byte{0xEF, 0xBB, 0xBF}))
	if err := json.Unmarshal(body, target); err != nil {
		return fmt.Errorf("respuesta inesperada del SRI: %w", err)
	}
	return nil
}

func (s *RUCService) exists(ctx context.Context, ruc string) (bool, error) {
	if cached, ok := s.cached(ruc); ok {
		return cached, nil
	}

	requestURL := s.endpoint + "?numeroRuc=" + url.QueryEscape(ruc)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return false, err
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("User-Agent", "osint-api/1.0")

	response, err := s.client.Do(request)
	if err != nil {
		return false, err
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		return false, fmt.Errorf("el SRI respondió %s", response.Status)
	}

	body, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return false, err
	}
	body = bytes.TrimSpace(bytes.TrimPrefix(body, []byte{0xEF, 0xBB, 0xBF}))

	var exists bool
	if err := json.Unmarshal(body, &exists); err != nil {
		// Por si el SRI cambia a devolver "true"/"false" entre comillas.
		var text string
		if errText := json.Unmarshal(body, &text); errText != nil {
			return false, fmt.Errorf("respuesta inesperada del SRI: %q", string(body))
		}
		exists = strings.EqualFold(strings.TrimSpace(text), "true")
	}

	s.store(ruc, exists)
	return exists, nil
}

func (s *RUCService) cached(ruc string) (bool, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()

	entry, ok := s.cache[ruc]
	if !ok {
		return false, false
	}
	if time.Since(entry.at) > rucCacheTTL {
		delete(s.cache, ruc)
		return false, false
	}
	return entry.exists, true
}

func (s *RUCService) store(ruc string, exists bool) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(s.cache) >= rucCacheMax {
		// Poda simple: al llegar al tope se descarta la caché completa.
		s.cache = make(map[string]rucCacheEntry)
	}
	s.cache[ruc] = rucCacheEntry{exists: exists, at: time.Now()}
}
