package models

// Persona refleja las columnas disponibles en la tabla personas de osint2.
// El campo "direccion" conserva el nombre del contrato anterior, pero se
// alimenta de lugar_nacimiento (mapeo solicitado para la base nueva).
type Persona struct {
	Cedula             string `json:"cedula"`
	IndividualDactilar string `json:"individual_dactilar"`
	Nombre             string `json:"nombre"`
	Direccion          string `json:"direccion"`
	Domicilio          string `json:"domicilio"`
	FechaNacimiento    string `json:"fecha_nacimiento"`
	FechaExpedicion    string `json:"fecha_expedicion"`
	EstadoCivil        string `json:"estado_civil"`
	Sexo               string `json:"sexo"`
	Nacionalidad       string `json:"nacionalidad"`
	Instruccion        string `json:"instruccion"`
	CondicionCiudadano string `json:"condicion_ciudadano"`
	NombrePadre        string `json:"nombre_padre"`
	NombreMadre        string `json:"nombre_madre"`
	CedulaPadre        string `json:"cedula_padre"`
	CedulaMadre        string `json:"cedula_madre"`
	Conyuge            string `json:"conyuge"`
	CedulaConyuge      string `json:"cedula_conyuge"`
}

type PersonaResumen struct {
	Cedula    string `json:"cedula"`
	Nombre    string `json:"nombre"`
	Direccion string `json:"direccion"`
}

type PersonaVistaPrevia struct {
	IndividualDactilar string `json:"individual_dactilar"`
	FechaExpedicion    string `json:"fecha_expedicion"`
	FechaNacimiento    string `json:"fecha_nacimiento"`
	NombreMadre        string `json:"nombre_madre"`
	NombrePadre        string `json:"nombre_padre"`
	Sexo               string `json:"sexo"`
	Nacionalidad       string `json:"nacionalidad"`
}

type PersonasResponse struct {
	Data        []PersonaResumen `json:"data"`
	Total       int64            `json:"total"`
	TotalCapped bool             `json:"total_capped"`
	Page        int              `json:"page"`
	PageSize    int              `json:"page_size"`
	TotalPages  int              `json:"total_pages"`
	HasMore     bool             `json:"has_more"`
}

type PersonaFamiliar struct {
	Cedula string `json:"cedula"`
	Nombre string `json:"nombre"`
}

type PersonaFamilyResponse struct {
	Hermanos []PersonaFamiliar `json:"hermanos"`
	Hijos    []PersonaFamiliar `json:"hijos"`
}

type PersonasFilters struct {
	Cedula    string
	Provincia string
	Nombre    string
	// Edad acepta una edad exacta ("20") o un rango ("17-20").
	Edad     string
	Page     int
	PageSize int
}
