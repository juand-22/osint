import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  isValidElement,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  fetchCuposPorCedula,
  fetchEstudiantesByIdentificacion,
  fetchInstitucionesDocente,
  fetchPersonaByCedula,
  fetchPersonaFamily,
  fetchPersonaRuc,
  fetchPersonaRucEstablishments,
  fetchPersonaRucInformation,
  UnauthorizedError,
  type CupoUniversitario,
  type EstudianteInfo,
  type InstitucionDocente,
  type Persona,
  type PersonaFamilyResponse,
  type PersonaFamiliar,
  type RucEstablishment,
  type RucTaxpayerInformation,
} from '../api'
import { Avatar } from '../components/Avatar'
import { Navbar } from '../components/Navbar'
import { CheckIcon, CloseIcon, CopyIcon, EyeIcon, RefreshIcon } from '../components/icons'
import { ProfileIcon, type ProfileIconName } from '../components/profileIcons'
import { useAuth } from '../context/useAuth'
import { useLazyPersonaImage } from '../hooks/useLazyPersonaImage'

type FamilyRelationship = 'hermano' | 'hijo'
type Relationship = 'padre' | 'madre' | 'conyuge' | FamilyRelationship
type RouteState = {
  relationship?: Relationship
  returnTo?: string
  returnScrollY?: number
  returnPersonaCedula?: string
  previousProfile?: string
  previousProfileKind?: 'student-record' | 'school-teachers'
  previousScrollY?: number
  restoreProfileScrollY?: number
  previousState?: RouteState
}
type PersonaResult = {
  key: string
  persona: Persona | null
  error: string | null
}
type FamilyResult = {
  key: string
  data: PersonaFamilyResponse | null
  error: string | null
}
type RucResult = {
  cedula: string
  exists: boolean | null
  error: string | null
}
type RucDetailsResult = {
  cedula: string
  contributors: RucTaxpayerInformation[] | null
  establishments: RucEstablishment[] | null
  loading: boolean
  error: string | null
}
function normalizedCedula(value: string | null | undefined) {
  if (typeof value !== 'string') return null
  const cedula = value.trim()
  if (!/^\d{9,10}$/.test(cedula)) return null
  return cedula.padStart(10, '0')
}

function firstValue(...values: Array<string | undefined>) {
  return values.find((value) => value?.trim())?.trim() || '—'
}

function ProfileField({
  label,
  value,
  mono = false,
  icon,
  onActivate,
  hint,
  copyValue,
  expanded,
  controls,
  fieldRef,
}: {
  label: string
  value: ReactNode
  mono?: boolean
  icon?: ProfileIconName
  onActivate?: () => void
  hint?: string
  copyValue?: string
  expanded?: boolean
  controls?: string
  fieldRef?: RefObject<HTMLDivElement | null>
}) {
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  const autoCopy =
    icon &&
    typeof value === 'string' &&
    value !== '—' &&
    value !== 'Consultando…' &&
    value.trim()
      ? value
      : undefined
  const copyText = copyValue ?? autoCopy
  const valueClass = typeof value === 'string'
    ? value.trim() && value.trim() !== '—' && value.trim() !== 'Consultando…' && value.trim() !== 'No disponible'
      ? 'profile-field--filled'
      : 'profile-field--empty'
    : isValidElement<{ className?: string }>(value) && (value.props.className?.includes('spinner') || value.props.className?.includes('is-error'))
      ? 'profile-field--empty'
      : 'profile-field--filled'

  async function copyResult(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    if (!copyText) return

    try {
      await navigator.clipboard.writeText(copyText)
    } catch {
      const area = document.createElement('textarea')
      area.value = copyText
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }

    setCopied(true)
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div
      ref={fieldRef}
      className={`profile-field ${valueClass}${onActivate ? ' profile-field--clickable' : ''}`}
      role={onActivate ? 'button' : undefined}
      tabIndex={onActivate ? 0 : undefined}
      aria-expanded={onActivate ? expanded : undefined}
      aria-controls={onActivate && expanded ? controls : undefined}
      onClick={onActivate}
      onKeyDown={
        onActivate
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onActivate()
              }
            }
          : undefined
      }
    >
      {copyText && (
        <button
          type="button"
          className={`profile-field-copy${copied ? ' is-copied' : ''}`}
          onClick={copyResult}
          aria-label={copied ? 'Copiado' : `Copiar ${label}`}
          title={copied ? 'Copiado' : 'Copiar'}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      )}
      <dt>
        {icon && (
          <span className="profile-field-icon" aria-hidden="true">
            <ProfileIcon name={icon} />
          </span>
        )}
        <span className="profile-field-label">{label}</span>
      </dt>
      <dd className={mono ? 'mono' : undefined}>{value}</dd>
      {hint && <span className="profile-field-hint">{hint}</span>}
    </div>
  )
}

const rucFieldIcons: Record<string, ProfileIconName> = {
  'Razón social': 'nombre',
  Estado: 'servicio',
  'Actividad económica principal': 'profesion',
  'Tipo de contribuyente': 'ruc',
  Régimen: 'condicion',
  Categoría: 'instruccion',
  'Obligado a llevar contabilidad': 'servicio',
  'Agente de retención': 'condicion',
  'Contribuyente especial': 'condicion',
  'Inicio de actividades': 'expedicion',
  Cese: 'expedicion',
  'Reinicio de actividades': 'expedicion',
  'Última actualización': 'expedicion',
  'Motivo de suspensión/cancelación': 'condicion',
  'Contribuyente fantasma': 'denuncias',
  'Transacciones inexistentes': 'denuncias',
  'Nombre comercial': 'nombre',
  Tipo: 'profesion',
  Dirección: 'domicilio',
  Matriz: 'domicilio',
}

function RucProfileField({ label, value }: { label: string; value: string }) {
  return (
    <ProfileField
      label={label}
      value={value}
      icon={rucFieldIcons[label] ?? 'ruc'}
    />
  )
}

function FamilyMemberCard({
  persona,
  relationship,
  token,
  imageRequestKey,
  onUnauthorized,
  onOpen,
}: {
  persona: PersonaFamiliar
  relationship: FamilyRelationship
  token: string | null
  imageRequestKey: string
  onUnauthorized: () => void
  onOpen: (persona: PersonaFamiliar, relationship: FamilyRelationship) => void
}) {
  const relationshipLabel = relationship === 'hermano' ? 'Hermano/a' : 'Hijo/a'
  const cedula = normalizedCedula(persona.cedula)
  const photo = useLazyPersonaImage(
    cedula,
    token,
    imageRequestKey,
    onUnauthorized,
  )

  return (
    <article
      className="profile-parent profile-relative-card"
      aria-label={`${relationshipLabel}: ${persona.nombre || 'sin nombre'}`}
    >
      <Avatar
        key={`${imageRequestKey}:${cedula ?? ''}`}
        name={persona.nombre}
        imageURL={photo.imageURL ?? undefined}
        onShowPhoto={photo.canShow ? photo.showPhoto : undefined}
        loading={photo.isLoading}
        photoError={photo.error}
        unavailable={photo.unavailable}
        size="xl"
      />
      <span className="profile-parent-role" aria-hidden="true">
        {relationshipLabel}
      </span>
      <span className="profile-parent-cedula mono">
        {cedula || 'Cédula no registrada'}
      </span>
      <h3>{persona.nombre || 'Sin información'}</h3>
      <button
        type="button"
        className="button button-primary"
        disabled={!cedula}
        onClick={() => onOpen(persona, relationship)}
      ><EyeIcon />

        Ver ficha completa
      </button>
    </article>
  )
}

function FamilyGroup({
  title,
  emptyMessage,
  people,
  relationship,
  token,
  imageRequestKey,
  onUnauthorized,
  onOpen,
}: {
  title: string
  emptyMessage: string
  people: PersonaFamiliar[]
  relationship: FamilyRelationship
  token: string | null
  imageRequestKey: string
  onUnauthorized: () => void
  onOpen: (persona: PersonaFamiliar, relationship: FamilyRelationship) => void
}) {
  return (
    <section className="profile-related-group">
      <div className="profile-related-heading">
        <h3>{title}</h3>
        <span className="profile-related-count">{people.length}</span>
      </div>
      {people.length === 0 ? (
        <p className="profile-family-empty">{emptyMessage}</p>
      ) : (
        <div className="profile-relative-grid">
          {people.map((person, index) => (
            <FamilyMemberCard
              key={`${person.cedula}:${index}`}
              persona={person}
              relationship={relationship}
              token={token}
              imageRequestKey={imageRequestKey}
              onUnauthorized={onUnauthorized}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export function PersonaPage() {
  const { cedula = '' } = useParams()
  const { token, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = location.state as RouteState | null
  const relationship = routeState?.relationship
  const backTo =
    routeState?.previousProfile ?? routeState?.returnTo ?? '/'
  const backLabel = routeState?.previousProfileKind === 'student-record'
    ? '← Volver al registro del paralelo'
    : routeState?.previousProfileKind === 'school-teachers'
      ? '← Volver a docentes'
      : routeState?.previousProfile
        ? '← Volver a ficha anterior'
        : '← Volver a búsqueda'

  const [personaResult, setPersonaResult] = useState<PersonaResult | null>(null)
  const [familyResult, setFamilyResult] = useState<FamilyResult | null>(null)
  const [studentRecordsResult, setStudentRecordsResult] = useState<{
    cedula: string
    records: EstudianteInfo[]
    error: string | null
  } | null>(null)
  const [teachingResult, setTeachingResult] = useState<{
    cedula: string
    records: InstitucionDocente[]
    error?: string
  } | null>(null)
  const [cuposResult, setCuposResult] = useState<{
    cedula: string
    records: CupoUniversitario[]
    error?: string
  } | null>(null)
  const [rucResult, setRucResult] = useState<RucResult | null>(null)
  const [rucDetailsResult, setRucDetailsResult] =
    useState<RucDetailsResult | null>(null)
  const [rucDetailsOpenCedula, setRucDetailsOpenCedula] =
    useState<string | null>(null)
  const rucDetailsController = useRef<AbortController | null>(null)
  const rucDetailsTrigger = useRef<HTMLDivElement | null>(null)
  const rucModalCloseButton = useRef<HTMLButtonElement | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [familyReloadKey, setFamilyReloadKey] = useState(0)

  const endSession = useCallback(() => signOut(), [signOut])
  const requestKey = `cedula:${cedula}:${reloadKey}`
  const currentPersonaResult =
    personaResult?.key === requestKey ? personaResult : null
  const persona = currentPersonaResult?.persona ?? null
  const error = currentPersonaResult?.error ?? null
  const loading = currentPersonaResult === null
  const familyRequestKey = `${requestKey}:family:${familyReloadKey}`
  const currentFamilyResult =
    familyResult?.key === familyRequestKey ? familyResult : null
  const family = currentFamilyResult?.data ?? null
  const familyError = currentFamilyResult?.error ?? null
  const familyLoading = Boolean(persona && currentFamilyResult === null)
  const normalizedPersonCedula = normalizedCedula(persona?.cedula)
  const currentStudentRecords = studentRecordsResult?.cedula === normalizedPersonCedula
    ? studentRecordsResult
    : null
  const currentTeaching = teachingResult?.cedula === normalizedPersonCedula ? teachingResult : null
  const currentCupos = cuposResult?.cedula === normalizedPersonCedula ? cuposResult : null
  const educationLoading = Boolean(normalizedPersonCedula && (!currentStudentRecords || !currentTeaching || !currentCupos))
  const studentRecords = currentStudentRecords?.records ?? []
  const teachingRecords = currentTeaching?.records ?? []
  const cupos = currentCupos?.records ?? []
  const hasSchoolRecords = studentRecords.length > 0 || teachingRecords.length > 0
  const hasEducationRecords = hasSchoolRecords || cupos.length > 0
  const cedulaPadre = normalizedCedula(persona?.cedula_padre)
  const cedulaMadre = normalizedCedula(persona?.cedula_madre)
  const cedulaConyuge = normalizedCedula(persona?.cedula_conyuge)
  const profilePhoto = useLazyPersonaImage(
    normalizedPersonCedula,
    token,
    requestKey,
    endSession,
  )
  const fatherPhoto = useLazyPersonaImage(
    cedulaPadre,
    token,
    `${requestKey}:padre`,
    endSession,
  )
  const motherPhoto = useLazyPersonaImage(
    cedulaMadre,
    token,
    `${requestKey}:madre`,
    endSession,
  )
  const spousePhoto = useLazyPersonaImage(
    cedulaConyuge,
    token,
    `${requestKey}:conyuge`,
    endSession,
  )
  const { showPhoto: showProfilePhoto } = profilePhoto

  useEffect(() => {
    if (!normalizedPersonCedula) return
    const controller = new AbortController()
    fetchEstudiantesByIdentificacion(normalizedPersonCedula, token, controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) {
          setStudentRecordsResult({ cedula: normalizedPersonCedula, records, error: null })
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setStudentRecordsResult({
          cedula: normalizedPersonCedula,
          records: [],
          error: cause instanceof Error ? cause.message : 'No se pudieron consultar los registros educativos.',
        })
      })
    return () => controller.abort()
  }, [endSession, normalizedPersonCedula, token])

  useEffect(() => {
    if (!normalizedPersonCedula) return
    const controller = new AbortController()
    fetchInstitucionesDocente(normalizedPersonCedula, token, controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) setTeachingResult({ cedula: normalizedPersonCedula, records })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setTeachingResult({
          cedula: normalizedPersonCedula,
          records: [],
          error: cause instanceof Error ? cause.message : 'No se pudieron consultar los registros docentes.',
        })
      })
    return () => controller.abort()
  }, [endSession, normalizedPersonCedula, token])

  useEffect(() => {
    if (persona) void showProfilePhoto()
  }, [persona, showProfilePhoto])

  useEffect(() => {
    if (!normalizedPersonCedula) return
    const controller = new AbortController()
    fetchCuposPorCedula(normalizedPersonCedula, token, controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) setCuposResult({ cedula: normalizedPersonCedula, records })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setCuposResult({
          cedula: normalizedPersonCedula,
          records: [],
          error: cause instanceof Error ? cause.message : 'No se pudieron consultar los cupos universitarios.',
        })
      })
    return () => controller.abort()
  }, [endSession, normalizedPersonCedula, token])

  useLayoutEffect(() => {
    if (
      loading &&
      typeof routeState?.restoreProfileScrollY === 'number'
    ) {
      return
    }
    window.scrollTo(
      0,
      typeof routeState?.restoreProfileScrollY === 'number'
        ? routeState.restoreProfileScrollY
        : 0,
    )
  }, [loading, requestKey, routeState?.restoreProfileScrollY])
  const currentRucResult =
    normalizedPersonCedula && rucResult?.cedula === normalizedPersonCedula
      ? rucResult
      : null
  const rucExists = currentRucResult?.exists ?? null
  const rucError = currentRucResult?.error ?? null
  const rucLoading = Boolean(normalizedPersonCedula && !currentRucResult)
  const currentRucDetails =
    normalizedPersonCedula &&
    rucDetailsResult?.cedula === normalizedPersonCedula
      ? rucDetailsResult
      : null
  const rucDetailsOpen = Boolean(
    normalizedPersonCedula &&
      normalizedPersonCedula === rucDetailsOpenCedula,
  )
  const rucCanOpen = Boolean(normalizedPersonCedula && rucExists)
  const loadRucDetails = useCallback(
    async (targetCedula: string) => {
      rucDetailsController.current?.abort()
      const controller = new AbortController()
      rucDetailsController.current = controller
      setRucDetailsResult({
        cedula: targetCedula,
        contributors: null,
        establishments: null,
        loading: true,
        error: null,
      })

      try {
        const [information, establishments] = await Promise.all([
          fetchPersonaRucInformation(targetCedula, token, controller.signal),
          fetchPersonaRucEstablishments(
            targetCedula,
            token,
            controller.signal,
          ),
        ])
        if (controller.signal.aborted) return
        setRucDetailsResult({
          cedula: targetCedula,
          contributors: information.contribuyentes,
          establishments,
          loading: false,
          error: null,
        })
      } catch (cause: unknown) {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setRucDetailsResult({
          cedula: targetCedula,
          contributors: null,
          establishments: null,
          loading: false,
          error:
            cause instanceof Error
              ? cause.message
              : 'No se pudo consultar la información del RUC en el SRI.',
        })
      }
    },
    [endSession, token],
  )

  useEffect(
    () => () => {
      rucDetailsController.current?.abort()
    },
    [normalizedPersonCedula],
  )

  useEffect(() => {
    if (!rucDetailsOpen) return

    const previousOverflow = document.body.style.overflow
    const trigger = rucDetailsTrigger.current
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRucDetailsOpenCedula(null)
        return
      }
      if (event.key !== 'Tab') return
      const modal = document.getElementById('ruc-modal')
      const focusable = modal?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)
    rucModalCloseButton.current?.focus()

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      trigger?.focus()
    }
  }, [rucDetailsOpen])

  useEffect(() => {
    if (!cedula) return

    const controller = new AbortController()
    let active = true

    fetchPersonaByCedula(cedula, token, controller.signal)
      .then((data) => {
        if (!active) return
        setPersonaResult({ key: requestKey, persona: data, error: null })
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setPersonaResult({
          key: requestKey,
          persona: null,
          error:
            cause instanceof Error
              ? cause.message
              : 'No se pudo consultar la ficha de la persona.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [cedula, endSession, requestKey, token])

  useEffect(() => {
    if (!normalizedPersonCedula) return

    const controller = new AbortController()
    let active = true

    fetchPersonaRuc(normalizedPersonCedula, token, controller.signal)
      .then((data) => {
        if (active) {
          setRucResult({
            cedula: normalizedPersonCedula,
            exists: data.tiene_ruc,
            error: null,
          })
        }
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setRucResult({
          cedula: normalizedPersonCedula,
          exists: null,
          error:
            cause instanceof Error
              ? cause.message
              : 'No se pudo consultar el RUC en el SRI.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [endSession, normalizedPersonCedula, token])

  useEffect(() => {
    if (!normalizedPersonCedula) return

    const controller = new AbortController()
    let active = true

    fetchPersonaFamily(normalizedPersonCedula, token, controller.signal)
      .then((data) => {
        if (active) {
          setFamilyResult({
            key: familyRequestKey,
            data,
            error: null,
          })
        }
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setFamilyResult({
          key: familyRequestKey,
          data: null,
          error:
            cause instanceof Error
              ? cause.message
              : 'No se pudieron consultar los familiares.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [endSession, familyRequestKey, normalizedPersonCedula, token])

  function openProfile(path: string, relativeRelationship: Relationship) {
    navigate(path, {
      state: {
        relationship: relativeRelationship,
        returnTo: routeState?.returnTo,
        returnScrollY: routeState?.returnScrollY,
        returnPersonaCedula: routeState?.returnPersonaCedula,
        previousProfile: `${location.pathname}${location.search}`,
        previousScrollY: window.scrollY,
        previousState: routeState ?? undefined,
      },
    })
  }

  function openRelative(relativeCedula: string, relativeRelationship: Relationship) {
    openProfile(`/persona/${encodeURIComponent(relativeCedula)}`, relativeRelationship)
  }

  function openFamilyMember(
    relativePersona: PersonaFamiliar,
    relativeRelationship: FamilyRelationship,
  ) {
    openProfile(
      `/persona/${encodeURIComponent(relativePersona.cedula.trim())}`,
      relativeRelationship,
    )
  }

  const backState = routeState?.previousProfile
    ? {
        ...routeState.previousState,
        restoreProfileScrollY: routeState.previousScrollY,
      }
    : typeof routeState?.returnScrollY === 'number'
      ? {
          restoreScrollY: routeState.returnScrollY,
          restorePersonaCedula: routeState.returnPersonaCedula,
        }
      : undefined

  const relationshipLabel =
    relationship === 'conyuge'
      ? 'cónyuge'
      : relationship === 'hermano'
        ? 'hermano/a'
        : relationship === 'hijo'
          ? 'hijo/a'
          : relationship

  return (
    <div className="app-background">
      <Navbar />

      <main className="app profile-page">
        <div className="profile-page-actions">
          <Link className="button button-ghost" to={backTo} state={backState}>
            {backLabel}
          </Link>
        </div>

        {loading ? (
          <section className="panel profile-state" role="status">
            <span className="spinner" aria-label="Cargando" />
            Cargando ficha…
          </section>
        ) : error ? (
          <section className="panel profile-state" role="alert">
            <h1>No se pudo abrir la ficha</h1>
            <p>{error}</p>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setReloadKey((key) => key + 1)}
            ><RefreshIcon />

              Reintentar
            </button>
          </section>
        ) : persona ? (
          <>
            <header className="profile-heading">
              <div className="profile-person">
                <Avatar
                  persona={persona}
                  imageURL={profilePhoto.imageURL ?? undefined}
                  onShowPhoto={
                    profilePhoto.canShow ? profilePhoto.showPhoto : undefined
                  }
                  loading={profilePhoto.isLoading}
                  photoError={profilePhoto.error}
                  unavailable={profilePhoto.unavailable}
                  size="xl"
                />
                <div>
                  <span className="eyebrow">
                    {relationship ? `Ficha de ${relationshipLabel}` : 'Ficha completa'}
                  </span>
                  <h1 className="hero__title">{persona.nombre || 'Sin nombre'}</h1>
                  <span className="mono profile-cedula">
                    {normalizedPersonCedula || persona.cedula || '—'}
                  </span>
                </div>
              </div>
              {profilePhoto.imageURL && (
                <a
                  className="button button-ghost"
                  href={profilePhoto.imageURL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir imagen original
                </a>
              )}
            </header>

            <nav className="profile-index" aria-label="Secciones de la ficha">
              <a href="#profile-identification">Identificación</a>
              <a href="#profile-personal">Datos personales</a>
              <a href="#profile-queries">Consultas</a>
              <a href="#student-records-title">Colegio</a>
              <a href="#profile-family">Familia</a>
            </nav>

            <div className="profile-grid">
              <section className="panel profile-card profile-card-wide">
                <div className="panel-heading">
                  <div>
                    <h2>Identificación y datos personales</h2>
                    <p>Información personal disponible para esta persona.</p>
                  </div>
                </div>
                <dl className="profile-fields">
                  <div className="profile-field-group-title" id="profile-identification"><h3>Identificación</h3></div>
                  <ProfileField
                    icon="cedula"
                    label="Cédula"
                    value={normalizedPersonCedula || persona.cedula || '—'}
                    mono
                  />
                  <div className="profile-field-group-title" id="profile-queries"><h3>Consultas y registros</h3></div>
                  <ProfileField
                    icon="ruc"
                    label="RUC (SRI)"
                    fieldRef={rucDetailsTrigger}
                    expanded={rucDetailsOpen}
                    controls="ruc-modal"
                    onActivate={
                      rucCanOpen
                        ? () => {
                            if (!normalizedPersonCedula) return
                            if (rucDetailsOpen) {
                              setRucDetailsOpenCedula(null)
                              return
                            }
                            setRucDetailsOpenCedula(normalizedPersonCedula)
                            if (!currentRucDetails || currentRucDetails.error) {
                              void loadRucDetails(normalizedPersonCedula)
                            }
                          }
                        : undefined
                    }
                    hint={rucCanOpen ? 'Clic para ver' : undefined}
                    value={
                      !normalizedPersonCedula ? (
                        '—'
                      ) : rucLoading ? (
                        <span
                          className="spinner"
                          role="status"
                          aria-label="Consultando RUC en el SRI"
                        />
                      ) : rucError ? (
                        <span className="ruc-badge is-error" title={rucError}>
                          No disponible
                        </span>
                      ) : rucExists ? (
                        <span className="ruc-badge is-yes">Sí</span>
                      ) : (
                        <span className="ruc-badge is-no">No</span>
                      )
                    }
                  />
                  <ProfileField
                    icon="denuncias"
                    label="Denuncias (Fiscalía)"
                    value={<span className="ruc-badge is-error">No disponible</span>}
                  />
                  <div className="profile-field-group-title" id="profile-personal"><h3>Datos personales</h3></div>
                  <ProfileField
                    icon="nombre"
                    label="Nombre completo"
                    value={firstValue(persona.nombre)}
                  />
                  <ProfileField
                    icon="nacimiento"
                    label="Fecha de nacimiento"
                    value={firstValue(persona.fecha_nacimiento)}
                    mono
                  />
                  <ProfileField
                    icon="dactilar"
                    label="Individual dactilar"
                    value={persona.individual_dactilar || '—'}
                    mono
                  />
                  <ProfileField
                    icon="expedicion"
                    label="Fecha de expedición"
                    value={firstValue(persona.fecha_expedicion)}
                    mono
                  />
                  <ProfileField
                    icon="sexo"
                    label="Sexo"
                    value={persona.sexo || '—'}
                  />
                  <ProfileField
                    icon="estado-civil"
                    label="Estado civil"
                    value={firstValue(persona.estado_civil)}
                  />
                  <div className="profile-field-group-title"><h3>Residencia y ciudadanía</h3></div>
                  <ProfileField
                    icon="lugar"
                    label="Lugar de nacimiento"
                    value={firstValue(persona.direccion)}
                  />
                  <ProfileField
                    icon="domicilio"
                    label="Domicilio"
                    value={firstValue(persona.domicilio)}
                  />
                  <ProfileField
                    icon="nacionalidad"
                    label="Nacionalidad"
                    value={persona.nacionalidad || '—'}
                  />
                  <ProfileField
                    icon="instruccion"
                    label="Instrucción"
                    value={persona.instruccion || '—'}
                  />
                  <ProfileField
                    icon="condicion"
                    label="Condición"
                    value={firstValue(persona.condicion_ciudadano)}
                  />
                </dl>
                {rucDetailsOpen &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div
                      className="ruc-modal-overlay"
                      onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                          setRucDetailsOpenCedula(null)
                        }
                      }}
                    >
                      <section
                        className="ruc-modal"
                        id="ruc-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="ruc-modal-title"
                      >
                        <header className="ruc-modal-header">
                          <div className="ruc-modal-heading">
                            <span className="ruc-modal-heading-icon" aria-hidden="true">
                              <ProfileIcon name="ruc" />
                            </span>
                            <div>
                              <span className="drawer-kicker">Consulta del SRI</span>
                              <h2 id="ruc-modal-title">Información del RUC</h2>
                              <p>Datos del contribuyente y sus establecimientos registrados.</p>
                            </div>
                          </div>
                          <button
                            ref={rucModalCloseButton}
                            type="button"
                            className="close-button"
                            aria-label="Cerrar información del RUC"
                            onClick={() => setRucDetailsOpenCedula(null)}
                          ><CloseIcon />
                          </button>
                        </header>
                        <div className="ruc-modal-body" aria-live="polite">
                          <div className="ruc-details">
                            {(!currentRucDetails ||
                              currentRucDetails.loading) && (
                              <p className="profile-family-status">
                                <span
                                  className="spinner"
                                  aria-label="Cargando"
                                />
                                Consultando información del RUC…
                              </p>
                            )}
                            {currentRucDetails?.error && (
                              <div>
                                <p className="civil-error" role="alert">
                                  {currentRucDetails.error}
                                </p>
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => {
                                    if (normalizedPersonCedula) {
                                      void loadRucDetails(
                                        normalizedPersonCedula,
                                      )
                                    }
                                  }}
                                ><RefreshIcon />

                                  Reintentar consulta
                                </button>
                              </div>
                            )}
                            {currentRucDetails &&
                              !currentRucDetails.loading &&
                              !currentRucDetails.error && (
                        <>
                          {currentRucDetails.contributors?.map(
                            (contributor, index) => {
                              const dates =
                                contributor.informacionFechasContribuyente
                              return (
                                <section
                                  className="ruc-details-group"
                                  key={`${contributor.razonSocial}-${index}`}
                                >
                                  <h3><span className="ruc-section-icon" aria-hidden="true"><ProfileIcon name="nombre" /></span>Información del contribuyente</h3>
                                  <dl className="profile-fields">
                                    <RucProfileField
                                      label="Razón social"
                                      value={contributor.razonSocial || '—'}
                                    />
                                    <RucProfileField
                                      label="Estado"
                                      value={
                                        contributor.estadoContribuyenteRuc ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Actividad económica principal"
                                      value={
                                        contributor.actividadEconomicaPrincipal ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Tipo de contribuyente"
                                      value={
                                        contributor.tipoContribuyente || '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Régimen"
                                      value={contributor.regimen || '—'}
                                    />
                                    <RucProfileField
                                      label="Categoría"
                                      value={contributor.categoria || '—'}
                                    />
                                    <RucProfileField
                                      label="Obligado a llevar contabilidad"
                                      value={
                                        contributor.obligadoLlevarContabilidad ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Agente de retención"
                                      value={
                                        contributor.agenteRetencion || '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Contribuyente especial"
                                      value={
                                        contributor.contribuyenteEspecial ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Inicio de actividades"
                                      value={
                                        dates?.fechaInicioActividades || '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Cese"
                                      value={dates?.fechaCese || '—'}
                                    />
                                    <RucProfileField
                                      label="Reinicio de actividades"
                                      value={
                                        dates?.fechaReinicioActividades || '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Última actualización"
                                      value={dates?.fechaActualizacion || '—'}
                                    />
                                    <RucProfileField
                                      label="Motivo de suspensión/cancelación"
                                      value={
                                        contributor.motivoCancelacionSuspension ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Contribuyente fantasma"
                                      value={
                                        contributor.contribuyenteFantasma ||
                                        '—'
                                      }
                                    />
                                    <RucProfileField
                                      label="Transacciones inexistentes"
                                      value={
                                        contributor.transaccionesInexistente ||
                                        '—'
                                      }
                                    />
                                  </dl>
                                </section>
                              )
                            },
                          )}
                          {!currentRucDetails.contributors?.length && (
                            <p className="profile-family-empty">
                              El SRI no devolvió información del contribuyente.
                            </p>
                          )}
                          <section className="ruc-details-group">
                            <h3><span className="ruc-section-icon" aria-hidden="true"><ProfileIcon name="domicilio" /></span>Establecimientos</h3>
                            {currentRucDetails.establishments?.length ? (
                              <div className="ruc-establishment-grid">
                                {currentRucDetails.establishments.map(
                                  (establishment, index) => (
                                    <article
                                      className="ruc-establishment"
                                      key={`${establishment.numeroEstablecimiento}-${index}`}
                                    >
                                      <h4>
                                        <span className="ruc-establishment-icon" aria-hidden="true">
                                          <ProfileIcon name="domicilio" />
                                        </span>
                                        Establecimiento{' '}
                                        {establishment.numeroEstablecimiento ||
                                          index + 1}
                                      </h4>
                                      <dl className="profile-fields">
                                        <RucProfileField
                                          label="Nombre comercial"
                                          value={
                                            establishment.nombreFantasiaComercial ||
                                            '—'
                                          }
                                        />
                                        <RucProfileField
                                          label="Tipo"
                                          value={
                                            establishment.tipoEstablecimiento ||
                                            '—'
                                          }
                                        />
                                        <RucProfileField
                                          label="Dirección"
                                          value={
                                            establishment.direccionCompleta ||
                                            '—'
                                          }
                                        />
                                        <RucProfileField
                                          label="Estado"
                                          value={establishment.estado || '—'}
                                        />
                                        <RucProfileField
                                          label="Matriz"
                                          value={establishment.matriz || '—'}
                                        />
                                      </dl>
                                    </article>
                                  ),
                                )}
                              </div>
                            ) : (
                              <p className="profile-family-empty">
                                No se encontraron establecimientos.
                              </p>
                            )}
                          </section>
                        </>
                      )}
                          </div>
                        </div>
                      </section>
                    </div>,
                    document.body,
                  )}
              </section>

              <section id="student-records-title" className="panel profile-card profile-card-wide student-records-panel" aria-label="Registros educativos">
                {educationLoading && (
                  <div className="profile-family-status" role="status">
                    <span className="spinner" aria-label="Cargando" />
                    Consultando registros educativos…
                  </div>
                )}
                {currentStudentRecords?.error && (
                  <p className="profile-family-empty" role="alert">{currentStudentRecords.error}</p>
                )}
                {currentTeaching?.error && (
                  <p className="profile-family-empty" role="alert">{currentTeaching.error}</p>
                )}
                {currentCupos?.error && (
                  <p className="profile-family-empty" role="alert">{currentCupos.error}</p>
                )}
                {!educationLoading && !currentStudentRecords?.error && !currentTeaching?.error && !currentCupos?.error && !hasEducationRecords && (
                  <p className="profile-family-empty">No hay registros educativos para esta identificación.</p>
                )}
                {hasEducationRecords && (
                  <div className="student-records-grid">
                    {hasSchoolRecords && (
                      <div className="panel-heading student-records-subtitle"><h2>Registros de colegio</h2></div>
                    )}
                    {teachingRecords.map((institution) => (
                      <article className="student-record-card" key={`docente:${institution.codigo}`}>
                        <h3>
                          <span className="profile-field-icon"><ProfileIcon name="profesion" /></span>
                          <span className="profile-field-label">{institution.nombre}</span>
                        </h3>
                        <hr className="student-record-card__divider" />
                        <p className="student-record-card__role">Docente</p>
                        <Link
                          className="button button-primary student-record-card__action"
                          to={`/unidades-educativas/${encodeURIComponent(institution.codigo)}`}
                          state={{
                            personaOrigin: {
                              to: `${location.pathname}${location.search}${location.hash}`,
                              state: routeState,
                            },
                          }}
                        >
                          <EyeIcon /> Ver institución
                        </Link>
                      </article>
                    ))}
                    {studentRecords.map((record, index) => (
                      <article className="student-record-card" key={`${record.institucion}-${record.anio}-${record.nombreParalelo}-${index}`}>
                        <h3>
                          <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
                          <span className="profile-field-label">{record.institucion || 'Institución no disponible'}</span>
                        </h3>
                        <hr className="student-record-card__divider" />
                        <dl>
                          <div>
                            <dt>
                              <span className="profile-field-icon"><ProfileIcon name="expedicion" /></span>
                              <span className="student-record-card__label">Año</span>
                            </dt>
                            <dd>{record.anio || '—'}</dd>
                          </div>
                          <div>
                            <dt>
                              <span className="profile-field-icon"><ProfileIcon name="nombre" /></span>
                              <span className="student-record-card__label">Paralelo</span>
                            </dt>
                            <dd>{record.nombreParalelo || '—'}</dd>
                          </div>
                        </dl>
                        <Link
                          className="button button-primary student-record-card__action"
                          to={`/persona/${encodeURIComponent(cedula)}/colegio/${index + 1}`}
                          state={routeState}
                        >
                          <EyeIcon /> Ver registros
                        </Link>
                      </article>
                    ))}
                    {cupos.length > 0 && hasSchoolRecords && (
                      <hr className="student-records-divider" />
                    )}
                    {cupos.length > 0 && (
                      <div className="panel-heading student-records-subtitle"><h2>Registros de universidad</h2></div>
                    )}
                    {cupos.map((cupo, index) => {
                      const details: { label: string; value: string; icon: ProfileIconName }[] = [
                        { label: 'Carrera', value: cupo.carrera, icon: 'instruccion' },
                        { label: 'Período', value: cupo.perNombre, icon: 'expedicion' },
                        { label: 'Jornada', value: cupo.jornada, icon: 'expedicion' },
                        { label: 'Campus', value: cupo.campus, icon: 'lugar' },
                        { label: 'Nota de postulación', value: cupo.notaPostula, icon: 'condicion' },
                      ]
                      return (
                        <article className="student-record-card" key={`cupo:${index}`}>
                          <h3>
                            <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
                            <span className="profile-field-label">{cupo.nombreInstitucion || 'Institución no disponible'}</span>
                          </h3>
                          <hr className="student-record-card__divider" />
                          <p className="student-record-card__role">Cupo universitario</p>
                          <dl>
                            {details.map(({ label, value, icon }) => (
                              <div key={label}>
                                <dt>
                                  <span className="profile-field-icon"><ProfileIcon name={icon} /></span>
                                  <span className="student-record-card__label">{label}</span>
                                </dt>
                                <dd>{firstValue(value)}</dd>
                              </div>
                            ))}
                          </dl>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>

              <section className="panel profile-card profile-card-wide" id="profile-family">
                <div className="panel-heading">
                  <div>
                    <h2>Información familiar</h2>
                    <p>Padres, cónyuge, hermanos e hijos vinculados por cédula.</p>
                  </div>
                </div>
                <div className="profile-parents">
                  <article className="profile-parent" aria-label="Padre">
                    <Avatar
                      key={`${requestKey}:padre:${cedulaPadre ?? ''}`}
                      name={persona.nombre_padre}
                      imageURL={fatherPhoto.imageURL ?? undefined}
                      onShowPhoto={
                        fatherPhoto.canShow ? fatherPhoto.showPhoto : undefined
                      }
                      loading={fatherPhoto.isLoading}
                      photoError={fatherPhoto.error}
                      unavailable={fatherPhoto.unavailable}
                      size="xl"
                    />
                    <span className="profile-parent-role" aria-hidden="true">
                      Padre
                    </span>
                    <span className="profile-parent-cedula mono">
                      {cedulaPadre || 'Cédula no registrada'}
                    </span>
                    <h3>{persona.nombre_padre || 'Sin información'}</h3>
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={!cedulaPadre}
                      onClick={() => {
                        if (cedulaPadre) openRelative(cedulaPadre, 'padre')
                      }}
                    ><EyeIcon />

                      Ver ficha completa
                    </button>
                  </article>
                  <article className="profile-parent" aria-label="Madre">
                    <Avatar
                      key={`${requestKey}:madre:${cedulaMadre ?? ''}`}
                      name={persona.nombre_madre}
                      imageURL={motherPhoto.imageURL ?? undefined}
                      onShowPhoto={
                        motherPhoto.canShow ? motherPhoto.showPhoto : undefined
                      }
                      loading={motherPhoto.isLoading}
                      photoError={motherPhoto.error}
                      unavailable={motherPhoto.unavailable}
                      size="xl"
                    />
                    <span className="profile-parent-role" aria-hidden="true">
                      Madre
                    </span>
                    <span className="profile-parent-cedula mono">
                      {cedulaMadre || 'Cédula no registrada'}
                    </span>
                    <h3>{persona.nombre_madre || 'Sin información'}</h3>
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={!cedulaMadre}
                      onClick={() => {
                        if (cedulaMadre) openRelative(cedulaMadre, 'madre')
                      }}
                    ><EyeIcon />

                      Ver ficha completa
                    </button>
                  </article>
                </div>
                {cedulaConyuge && (
                  <div className="profile-spouse">
                    <article className="profile-parent" aria-label="Cónyuge">
                      <Avatar
                        key={`${requestKey}:conyuge:${cedulaConyuge}`}
                        name={persona.conyuge}
                        imageURL={spousePhoto.imageURL ?? undefined}
                        onShowPhoto={
                          spousePhoto.canShow ? spousePhoto.showPhoto : undefined
                        }
                        loading={spousePhoto.isLoading}
                        photoError={spousePhoto.error}
                        unavailable={spousePhoto.unavailable}
                        size="xl"
                      />
                      <span className="profile-parent-role" aria-hidden="true">
                        Cónyuge
                      </span>
                      <span className="profile-parent-cedula mono">
                        {cedulaConyuge}
                      </span>
                      <h3>{persona.conyuge || 'Sin información'}</h3>
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={() => openRelative(cedulaConyuge, 'conyuge')}
                      ><EyeIcon />

                        Ver ficha completa
                      </button>
                    </article>
                  </div>
                )}
                {!cedulaConyuge && (
                  <dl className="profile-fields profile-family-fields">
                    <ProfileField label="Cónyuge" value={persona.conyuge || '—'} />
                  </dl>
                )}
                {familyLoading && (
                  <div className="profile-family-status" role="status">
                    <span className="spinner" aria-label="Cargando" />
                    Consultando hermanos e hijos…
                  </div>
                )}
                {familyError && (
                  <div className="profile-family-error" role="alert">
                    <p>{familyError}</p>
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => setFamilyReloadKey((key) => key + 1)}
                    ><RefreshIcon />

                      Reintentar
                    </button>
                  </div>
                )}
                {family && (
                  <div className="profile-family-results">
                    <FamilyGroup
                      title="Hermanos"
                      emptyMessage="No se encontraron hermanos con cédula parental compartida."
                      people={family.hermanos}
                      relationship="hermano"
                      token={token}
                      imageRequestKey={familyRequestKey}
                      onUnauthorized={endSession}
                      onOpen={openFamilyMember}
                    />
                    <FamilyGroup
                      title="Hijos"
                      emptyMessage="No se encontraron hijos asociados a esta cédula."
                      people={family.hijos}
                      relationship="hijo"
                      token={token}
                      imageRequestKey={familyRequestKey}
                      onUnauthorized={endSession}
                      onOpen={openFamilyMember}
                    />
                  </div>
                )}
              </section>
            </div>
          </>
        ) : (
          <section className="panel profile-state" role="alert">
            No se encontró una ficha para esta cédula.
          </section>
        )}
      </main>
    </div>
  )
}
