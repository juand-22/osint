package models

import "encoding/json"

// RUCResponse indica si una persona está registrada con RUC en el SRI.
// El RUC de una persona natural se forma con su cédula más el sufijo "001".
type RUCResponse struct {
	Cedula   string `json:"cedula"`
	RUC      string `json:"ruc"`
	TieneRUC bool   `json:"tiene_ruc"`
}

type RUCInfoResponse struct {
	Contribuyentes []RUCContribuyente `json:"contribuyentes"`
	Encuesta       *RUCEncuesta       `json:"encuesta"`
}

type RUCContribuyente struct {
	NumeroRUC                      string                  `json:"numeroRuc"`
	RazonSocial                    string                  `json:"razonSocial"`
	EstadoContribuyenteRUC         string                  `json:"estadoContribuyenteRuc"`
	ActividadEconomicaPrincipal    string                  `json:"actividadEconomicaPrincipal"`
	TipoContribuyente              string                  `json:"tipoContribuyente"`
	Regimen                        string                  `json:"regimen"`
	Categoria                      string                  `json:"categoria"`
	ObligadoLlevarContabilidad     string                  `json:"obligadoLlevarContabilidad"`
	AgenteRetencion                string                  `json:"agenteRetencion"`
	ContribuyenteEspecial          string                  `json:"contribuyenteEspecial"`
	InformacionFechasContribuyente *RUCFechasContribuyente `json:"informacionFechasContribuyente"`
	RepresentantesLegales          json.RawMessage         `json:"representantesLegales"`
	MotivoCancelacionSuspension    *string                 `json:"motivoCancelacionSuspension"`
	ContribuyenteFantasma          string                  `json:"contribuyenteFantasma"`
	TransaccionesInexistente       string                  `json:"transaccionesInexistente"`
}

type RUCFechasContribuyente struct {
	FechaInicioActividades   string `json:"fechaInicioActividades"`
	FechaCese                string `json:"fechaCese"`
	FechaReinicioActividades string `json:"fechaReinicioActividades"`
	FechaActualizacion       string `json:"fechaActualizacion"`
}

type RUCEncuesta struct {
	Habilitada bool    `json:"habilitada"`
	URL        *string `json:"url"`
}

type RUCEstablecimiento struct {
	NombreFantasiaComercial *string `json:"nombreFantasiaComercial"`
	TipoEstablecimiento     string  `json:"tipoEstablecimiento"`
	DireccionCompleta       string  `json:"direccionCompleta"`
	Estado                  string  `json:"estado"`
	NumeroEstablecimiento   string  `json:"numeroEstablecimiento"`
	Matriz                  string  `json:"matriz"`
}
