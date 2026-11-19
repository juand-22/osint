package models

// EstudianteInfo reúne los datos del registro escolar y sus referencias.
type EstudianteInfo struct {
	Identificacion string `json:"identificacion"`
	Institucion    string `json:"institucion"`
	InsestCodigo   string `json:"insestCodigo,omitempty"`
	Anio           string `json:"anio"`
	NombreParalelo string `json:"nombreParalelo"`
	CurparCodigo   string `json:"curparCodigo"`
}

type EstudianteParalelo struct {
	Identificacion string `json:"identificacion"`
	Nombres        string `json:"nombres"`
}
