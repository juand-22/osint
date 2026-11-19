export type Persona = {
  cedula: string
  individual_dactilar: string
  nombre: string
  /** En osint2 se alimenta de lugar_nacimiento. */
  direccion: string
  domicilio: string
  fecha_nacimiento: string
  fecha_expedicion: string
  estado_civil: string
  sexo: string
  nacionalidad: string
  instruccion: string
  condicion_ciudadano: string
  nombre_padre: string
  nombre_madre: string
  cedula_padre?: string | null
  cedula_madre?: string | null
  conyuge: string
  cedula_conyuge?: string | null
}

export type PersonaResumen = Pick<Persona, 'cedula' | 'nombre' | 'direccion'>

export type PersonaVistaPrevia = Pick<Persona,
  | 'individual_dactilar'
  | 'fecha_expedicion'
  | 'fecha_nacimiento'
  | 'nombre_madre'
  | 'nombre_padre'
  | 'sexo'
  | 'nacionalidad'
>

export type PersonaFilters = {
  cedula: string
  provincia: string
  nombre: string
  /** Edad exacta ("20") o rango ("17-20"). */
  edad: string
}

export type EstablecimientosResponse = {
  resultados: { codigo: string; nombre: string; estudiantesActuales: number; docentes: number }[]
  hayMas: boolean
}

export type DetalleEstablecimiento = {
  nombre: string
  amie: string
  tipo: string
  direccion: string
}

export type DocentesEstablecimientoResponse = {
  institucion: string
  docentes: { codigo: string; nombre: string }[]
}

export type InstitucionDocente = { codigo: string; nombre: string }

export type CupoUniversitario = {
  nombreInstitucion: string
  carrera: string
  jornada: string
  campus: string
  notaPostula: string
  perNombre: string
}

export type AnioLectivo = { codigo: string; inicio: string; fin: string }
export type CursoEstablecimiento = {
  grado: string
  paralelos: { codigo: string; nombre: string; estudiantes: number }[]
}

export type CursosEstablecimientoResponse = {
  cursos: CursoEstablecimiento[]
  estudiantes: number
}

export type PersonasResponse = {
  data: PersonaResumen[]
  total: number
  total_capped: boolean
  page: number
  page_size: number
  total_pages: number
  has_more: boolean
}

export type PersonaFamiliar = Pick<Persona, 'cedula' | 'nombre'>

export type PersonaFamilyResponse = {
  hermanos: PersonaFamiliar[]
  hijos: PersonaFamiliar[]
}

export type EstudianteInfo = {
  identificacion: string
  institucion: string
  insestCodigo?: string
  anio: string
  nombreParalelo: string
  curparCodigo: string
}

export type EstudianteParalelo = {
  identificacion: string
  nombres: string
}

export type RucResponse = {
  cedula: string
  ruc: string
  tiene_ruc: boolean
}

export type RucTaxpayerInformation = {
  razonSocial: string
  estadoContribuyenteRuc: string
  actividadEconomicaPrincipal: string
  tipoContribuyente: string
  regimen: string
  categoria: string
  obligadoLlevarContabilidad: string
  agenteRetencion: string
  contribuyenteEspecial: string
  informacionFechasContribuyente?: {
    fechaInicioActividades?: string
    fechaCese?: string
    fechaReinicioActividades?: string
    fechaActualizacion?: string
  } | null
  motivoCancelacionSuspension?: string | null
  contribuyenteFantasma: string
  transaccionesInexistente: string
}

export type RucInformationResponse = {
  contribuyentes: RucTaxpayerInformation[] | null
}

export type RucEstablishment = {
  nombreFantasiaComercial: string | null
  tipoEstablecimiento: string
  direccionCompleta: string
  estado: string
  numeroEstablecimiento: string
  matriz: string
}

export type AuthProfile = {
  uuid: string
  name: string
  username: string
}
