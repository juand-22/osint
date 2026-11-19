import type {
  AnioLectivo,
  CursosEstablecimientoResponse,
  DetalleEstablecimiento,
  DocentesEstablecimientoResponse,
  InstitucionDocente,
  CupoUniversitario,
  EstablecimientosResponse,
  EstudianteInfo,
  EstudianteParalelo,
  AuthProfile,
  PersonaFamilyResponse,
  Persona,
  PersonaFilters,
  PersonaVistaPrevia,
  PersonasResponse,
  RucEstablishment,
  RucInformationResponse,
  RucResponse,
} from './types'

const AUTH_TOKEN_STORAGE_KEY = 'osint.auth.token'
const AUTH_TOKEN_EXPIRY_KEY = 'osint.auth.expires_at'
const AUTH_PROFILE_NAME_STORAGE_KEY = 'osint.auth.profile_name'
const AUTH_PROFILE_USERNAME_STORAGE_KEY = 'osint.auth.profile_username'

export class UnauthorizedError extends Error {
  constructor() {
    super('La sesión expiró.')
    this.name = 'UnauthorizedError'
  }
}

export class PersonaImageNotFoundError extends Error {
  constructor() {
    super('No se encontró una imagen para esta persona.')
    this.name = 'PersonaImageNotFoundError'
  }
}

export function readAuthToken() {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
  const expiresAt = localStorage.getItem(AUTH_TOKEN_EXPIRY_KEY)

  if (!token || !expiresAt) {
    if (token || expiresAt) clearAuthToken()
    return null
  }

  const expirationTime = Date.parse(expiresAt)
  if (!Number.isFinite(expirationTime) || expirationTime <= Date.now()) {
    clearAuthToken()
    return null
  }

  return token
}

export function readAuthProfileName() {
  return localStorage.getItem(AUTH_PROFILE_NAME_STORAGE_KEY)
}

export function storeAuthProfileName(profileName: string) {
  localStorage.setItem(AUTH_PROFILE_NAME_STORAGE_KEY, profileName)
}

export function readAuthProfileUsername() {
  return localStorage.getItem(AUTH_PROFILE_USERNAME_STORAGE_KEY)
}

export function storeAuthProfileUsername(username: string) {
  localStorage.setItem(AUTH_PROFILE_USERNAME_STORAGE_KEY, username)
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY)
  localStorage.removeItem(AUTH_TOKEN_EXPIRY_KEY)
  localStorage.removeItem(AUTH_PROFILE_NAME_STORAGE_KEY)
  localStorage.removeItem(AUTH_PROFILE_USERNAME_STORAGE_KEY)
}

async function responseError(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { error?: string }
    return body.error || fallback
  } catch {
    return fallback
  }
}

async function apiFetch(
  url: string,
  token: string | null,
  signal?: AbortSignal,
) {
  const endpoint = token ? url : url.replace(/^\/api\//, '/api/public/')
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(endpoint, {
    headers,
    signal,
    credentials: 'omit',
  })

  if (token && response.status === 401) {
    throw new UnauthorizedError()
  }

  return response
}

export async function fetchAuthProfile(
  token: string,
  signal?: AbortSignal,
): Promise<AuthProfile> {
  const response = await apiFetch('/api/auth/profile', token, signal)
  if (!response.ok) {
    throw new Error(await responseError(response, 'No se pudo cargar el perfil.'))
  }

  return (await response.json()) as AuthProfile
}

export async function fetchHealth(token: string | null, signal?: AbortSignal) {
  const response = await apiFetch('/api/health', token, signal)
  if (!response.ok) {
    throw new Error(await responseError(response, 'API sin conexión.'))
  }
}

export async function fetchPersonas(
  filters: PersonaFilters,
  page: number,
  pageSize: number,
  token: string | null,
  signal?: AbortSignal,
): Promise<PersonasResponse> {
  const params = new URLSearchParams()

  if (filters.cedula.trim()) params.set('cedula', filters.cedula.trim())
  if (filters.provincia) params.set('provincia', filters.provincia)
  if (filters.nombre.trim()) params.set('nombre', filters.nombre.trim())
  if (filters.edad.trim()) params.set('edad', filters.edad.trim())
  params.set('page', String(page))
  params.set('page_size', String(pageSize))

  const response = await apiFetch(
    `/api/personas?${params.toString()}`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(response, 'No se pudo consultar la base de datos.'),
    )
  }

  return (await response.json()) as PersonasResponse
}

export async function fetchPersonaPreview(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<PersonaVistaPrevia> {
  const response = await apiFetch(`/api/personas/${encodeURIComponent(cedula)}`, token, signal)

  if (!response.ok) {
    throw new Error(
      await responseError(response, 'No se pudo consultar la ficha de la persona.'),
    )
  }

  return (await response.json()) as PersonaVistaPrevia
}

export async function fetchPersonaByCedula(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<Persona> {
  const response = await apiFetch(
    `/api/cedulas/${encodeURIComponent(cedula)}/persona`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(response, 'No se pudo consultar la ficha de la persona.'),
    )
  }

  return (await response.json()) as Persona
}

export async function fetchPersonaRuc(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<RucResponse> {
  const response = await apiFetch(
    `/api/cedulas/${encodeURIComponent(cedula)}/ruc`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(response, 'No se pudo consultar el RUC en el SRI.'),
    )
  }

  return (await response.json()) as RucResponse
}

export async function fetchPersonaRucInformation(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<RucInformationResponse> {
  const response = await apiFetch(
    `/api/cedulas/${encodeURIComponent(cedula)}/ruc/informacion`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(
        response,
        'No se pudo consultar la información del RUC en el SRI.',
      ),
    )
  }

  return (await response.json()) as RucInformationResponse
}

export async function fetchPersonaRucEstablishments(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<RucEstablishment[]> {
  const response = await apiFetch(
    `/api/cedulas/${encodeURIComponent(cedula)}/ruc/establecimientos`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(
        response,
        'No se pudieron consultar los establecimientos del RUC en el SRI.',
      ),
    )
  }

  return (await response.json()) as RucEstablishment[]
}

export async function fetchEstablecimientos(
  nombre: string,
  token: string | null,
  signal: AbortSignal,
): Promise<EstablecimientosResponse> {
  const params = new URLSearchParams({ nombre })
  const response = await apiFetch(`/api/establecimientos?${params}`, token, signal)
  if (!response.ok) {
    throw new Error(await responseError(response, 'No se pudieron buscar las unidades educativas.'))
  }
  return response.json()
}

async function fetchSchoolData<T>(path: string, token: string | null, signal: AbortSignal, fallback: string): Promise<T> {
  const response = await apiFetch(path, token, signal)
  if (!response.ok) throw new Error(await responseError(response, fallback))
  return response.json()
}

export function fetchDetalleEstablecimiento(codigo: string, token: string | null, signal: AbortSignal) {
  return fetchSchoolData<DetalleEstablecimiento>(
    `/api/establecimientos/${encodeURIComponent(codigo)}`, token, signal, 'No se pudo cargar la unidad educativa.',
  )
}

export function fetchAniosLectivos(token: string | null, signal: AbortSignal) {
  return fetchSchoolData<AnioLectivo[]>('/api/anios-lectivos', token, signal, 'No se pudieron cargar los años lectivos.')
}

export function fetchCuposPorCedula(cedula: string, token: string | null, signal: AbortSignal) {
  return fetchSchoolData<CupoUniversitario[]>(
    `/api/cedulas/${encodeURIComponent(cedula)}/cupos`, token, signal, 'No se pudieron consultar los cupos universitarios.',
  )
}

export function fetchInstitucionesDocente(cedula: string, token: string | null, signal: AbortSignal) {
  return fetchSchoolData<InstitucionDocente[]>(
    `/api/cedulas/${encodeURIComponent(cedula)}/instituciones-docente`, token, signal, 'No se pudieron consultar los registros docentes.',
  )
}

export function fetchDocentesEstablecimiento(codigo: string, token: string | null, signal: AbortSignal) {
  return fetchSchoolData<DocentesEstablecimientoResponse>(
    `/api/establecimientos/${encodeURIComponent(codigo)}/docentes`, token, signal, 'No se pudo cargar la lista de docentes.',
  )
}

export function fetchFichaDocente(plantel: string, docente: string, token: string | null, signal: AbortSignal) {
  return fetchSchoolData<{ cedula: string }>(
    `/api/establecimientos/${encodeURIComponent(plantel)}/docentes/${encodeURIComponent(docente)}/ficha`,
    token,
    signal,
    'No se pudo abrir la ficha del docente.',
  )
}

export async function fetchFotoDocente(
  plantel: string,
  docente: string,
  token: string | null,
  signal?: AbortSignal,
) {
  const response = await apiFetch(
    `/api/establecimientos/${encodeURIComponent(plantel)}/docentes/${encodeURIComponent(docente)}/foto`,
    token,
    signal,
  )
  if (response.status === 404) throw new PersonaImageNotFoundError()
  if (!response.ok) throw new Error('No se pudo cargar la foto.')
  return response.blob()
}

export function fetchCursosEstablecimiento(codigo: string, anio: string, token: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ anio })
  return fetchSchoolData<CursosEstablecimientoResponse>(
    `/api/establecimientos/${encodeURIComponent(codigo)}/cursos?${params}`, token, signal, 'No se pudieron cargar los cursos.',
  )
}

export function fetchSchoolSectionStudents(
  school: string,
  section: string,
  year: string,
  token: string | null,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ anio: year })
  const path = `/api/establecimientos/${encodeURIComponent(school)}/paralelos/${encodeURIComponent(section)}/estudiantes?${params}`
  return fetchSchoolData<EstudianteParalelo[]>(path, token, signal, 'No se pudo cargar la lista de estudiantes.')
}

export async function fetchPersonaFamily(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<PersonaFamilyResponse> {
  const response = await apiFetch(
    `/api/personas/${encodeURIComponent(cedula)}/familia`,
    token,
    signal,
  )

  if (!response.ok) {
    throw new Error(
      await responseError(response, 'No se pudo consultar la familia.'),
    )
  }

  return (await response.json()) as PersonaFamilyResponse
}

export async function fetchEstudiantesByIdentificacion(
  identificacion: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<EstudianteInfo[]> {
  const response = await apiFetch(
    `/api/estudiantes/${encodeURIComponent(identificacion)}`,
    token,
    signal,
  )
  if (response.status === 404) return []
  if (!response.ok) {
    throw new Error(await responseError(response, 'No se pudieron consultar los registros educativos.'))
  }
  return (await response.json()) as EstudianteInfo[]
}

export async function fetchEstudiantesByParalelo(
  codigo: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<EstudianteParalelo[]> {
  const response = await apiFetch(
    `/api/paralelos/${encodeURIComponent(codigo)}/estudiantes`,
    token,
    signal,
  )
  if (!response.ok) {
    throw new Error(await responseError(response, 'No se pudo consultar la lista de compañeros.'))
  }
  return (await response.json()) as EstudianteParalelo[]
}

export async function fetchPersonaImage(
  cedula: string,
  token: string | null,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await apiFetch(
    `/api/cedulas/${encodeURIComponent(cedula)}/imagen`,
    token,
    signal,
  )

  if (response.status === 404) {
    throw new PersonaImageNotFoundError()
  }

  if (!response.ok) {
    throw new Error(await responseError(response, 'No se pudo cargar la imagen.'))
  }

  return response.blob()
}
