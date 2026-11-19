package services

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRUCServiceObtainsInformationAndEstablishments(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		switch request.URL.Path {
		case "/informacion":
			if got := request.URL.Query().Get("ruc"); got != "1311025033001" {
				t.Errorf("RUC de información = %q, se esperaba %q", got, "1311025033001")
			}
			_, _ = writer.Write([]byte(`{"contribuyentes":[{"razonSocial":"ARTEAGA BRAVO SONIA ELIZABETH","estadoContribuyenteRuc":"SUSPENDIDO"}],"encuesta":{"habilitada":false,"url":null}}`))
		case "/establecimientos":
			if got := request.URL.Query().Get("numeroRuc"); got != "1311025033001" {
				t.Errorf("RUC de establecimientos = %q, se esperaba %q", got, "1311025033001")
			}
			_, _ = writer.Write([]byte(`[{"nombreFantasiaComercial":null,"tipoEstablecimiento":"MAT","direccionCompleta":"QUITO","estado":"CERRADO","numeroEstablecimiento":"001","matriz":"SI"}]`))
		default:
			http.NotFound(writer, request)
		}
	}))
	defer server.Close()

	service := &RUCService{
		infoEndpoint:           server.URL + "/informacion",
		establishmentsEndpoint: server.URL + "/establecimientos",
		client:                 server.Client(),
	}

	information, err := service.InformacionPorCedula(context.Background(), "1311025033")
	if err != nil {
		t.Fatalf("InformacionPorCedula() error = %v", err)
	}
	if len(information.Contribuyentes) != 1 {
		t.Fatalf("cantidad de contribuyentes = %d, se esperaba 1", len(information.Contribuyentes))
	}
	if got := information.Contribuyentes[0].EstadoContribuyenteRUC; got != "SUSPENDIDO" {
		t.Errorf("estado = %q, se esperaba %q", got, "SUSPENDIDO")
	}

	establishments, err := service.EstablecimientosPorCedula(context.Background(), "1311025033")
	if err != nil {
		t.Fatalf("EstablecimientosPorCedula() error = %v", err)
	}
	if len(establishments) != 1 {
		t.Fatalf("cantidad de establecimientos = %d, se esperaba 1", len(establishments))
	}
	if got := establishments[0].Estado; got != "CERRADO" {
		t.Errorf("estado del establecimiento = %q, se esperaba %q", got, "CERRADO")
	}
}
