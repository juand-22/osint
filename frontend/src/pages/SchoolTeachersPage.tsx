import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { fetchDocentesEstablecimiento, fetchFichaDocente, fetchFotoDocente, normalizeName, UnauthorizedError, type DocentesEstablecimientoResponse } from '../api'
import { Avatar } from '../components/Avatar'
import { Navbar } from '../components/Navbar'
import { ArrowLeftIcon, EyeIcon } from '../components/icons'
import { ProfileIcon } from '../components/profileIcons'
import { useAuth } from '../context/useAuth'
import { useLazyPersonaImage } from '../hooks/useLazyPersonaImage'

type Result = { codigo: string } & ({ data: DocentesEstablecimientoResponse } | { error: string })

function TeacherCard({ plantel, teacher, token, signOut, teacherSearch }: {
  plantel: string
  teacher: DocentesEstablecimientoResponse['docentes'][number]
  token: string | null
  signOut: () => void
  teacherSearch: string
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const profileRequest = useRef<AbortController | null>(null)
  const [opening, setOpening] = useState(false)
  const [profileError, setProfileError] = useState('')
  const fetchPhoto = useCallback(
    (codigo: string, authToken: string | null, signal?: AbortSignal) => fetchFotoDocente(plantel, codigo, authToken, signal),
    [plantel],
  )
  const photo = useLazyPersonaImage(teacher.codigo || null, token, `teacher:${plantel}`, signOut, fetchPhoto)

  useEffect(() => () => profileRequest.current?.abort(), [])

  async function openProfile() {
    if (profileRequest.current || !teacher.codigo) return
    const controller = new AbortController()
    profileRequest.current = controller
    setProfileError('')
    setOpening(true)
    try {
      const { cedula } = await fetchFichaDocente(plantel, teacher.codigo, token, controller.signal)
      if (controller.signal.aborted) return
      navigate(`/persona/${encodeURIComponent(cedula)}`, {
        state: {
          previousProfile: `${location.pathname}${location.search}${location.hash}`,
          previousProfileKind: 'school-teachers',
          previousState: { ...location.state, teacherSearch },
        },
      })
    } catch (error: unknown) {
      if (controller.signal.aborted) return
      if (error instanceof UnauthorizedError) {
        signOut()
        return
      }
      setProfileError(error instanceof Error ? error.message : 'No se pudo abrir la ficha del docente.')
    } finally {
      profileRequest.current = null
      if (!controller.signal.aborted) setOpening(false)
    }
  }

  return (
    <article className="profile-parent classmate-card">
      <Avatar
        name={teacher.nombre}
        imageURL={photo.imageURL ?? undefined}
        onShowPhoto={photo.canShow ? photo.showPhoto : undefined}
        loading={photo.isLoading}
        photoError={photo.error}
        unavailable={photo.unavailable}
        size="xl"
      />
      <h3>{teacher.nombre}</h3>
      <button type="button" className="button button-primary" disabled={!teacher.codigo || opening} onClick={openProfile}>
        <EyeIcon /> {opening ? 'Abriendo ficha…' : 'Ver ficha'}
      </button>
      {profileError && <p role="alert">{profileError}</p>}
    </article>
  )
}

export function SchoolTeachersPage() {
  const { codigo = '' } = useParams()
  const { search, state } = useLocation()
  const { token, signOut } = useAuth()
  const [result, setResult] = useState<Result | null>(null)
  const [nombre, setNombre] = useState(typeof state?.teacherSearch === 'string' ? state.teacherSearch : '')
  const current = result?.codigo === codigo ? result : null
  const data = current && 'data' in current ? current.data : null
  const terms = normalizeName(nombre).split(/\s+/).filter(Boolean)
  const filteredTeachers = data?.docentes
    .map((teacher, index) => ({ teacher, index }))
    .filter(({ teacher }) => {
      const name = normalizeName(teacher.nombre)
      return terms.every((term) => name.includes(term))
    }) ?? []

  useEffect(() => {
    window.scrollTo(0, 0)
    const controller = new AbortController()

    fetchDocentesEstablecimiento(codigo, token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ codigo, data })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof UnauthorizedError) {
          signOut()
          return
        }
        setResult({ codigo, error: error instanceof Error ? error.message : 'No se pudo cargar la lista de docentes.' })
      })

    return () => controller.abort()
  }, [codigo, signOut, token])

  return (
    <div className="app-background">
      <Navbar />
      <main className="app profile-page education-detail">
        <div className="profile-page-actions">
          <Link
            className="button button-ghost"
            to={{ pathname: `/unidades-educativas/${encodeURIComponent(codigo)}`, search }}
            state={state}
          >
            <ArrowLeftIcon /> Volver a la institución
          </Link>
        </div>
        <section className="panel profile-card education-detail__summary" aria-labelledby="school-teachers-title">
          <header className="education-detail__heading">
            <span className="profile-field-icon"><ProfileIcon name="grupo" /></span>
            <div>
              {data && <span className="eyebrow">Docentes</span>}
              <h1 id="school-teachers-title">{data?.institucion ?? 'Docentes de la institución'}</h1>
            </div>
          </header>
          {!current && (
            <p className="profile-family-status" role="status">
              <span className="spinner" aria-hidden="true" /> Cargando docentes…
            </p>
          )}
          {current && 'error' in current && <p className="profile-family-status" role="alert">{current.error}</p>}
          {data && !data.docentes.length && <p className="profile-family-status" role="status">No hay docentes registrados para este plantel.</p>}
        </section>
        {data && data.docentes.length > 0 && (
          <section className="panel profile-card education-detail__classmates" aria-labelledby="teacher-list-title">
            <div className="panel-heading">
              <h2 id="teacher-list-title">
                {data.docentes.length.toLocaleString('es-EC')} {data.docentes.length === 1 ? 'docente' : 'docentes'}
              </h2>
            </div>
            <div className={`field${terms.length ? ' field-active' : ''}`}>
              <label htmlFor="school-teacher-name">Buscar docente por nombre</label>
              <input
                id="school-teacher-name"
                type="search"
                value={nombre}
                onChange={(event) => setNombre(event.target.value)}
                placeholder="Nombre o apellido"
                autoComplete="off"
              />
            </div>
            {terms.length > 0 && (
              <p className="results-count" role="status">
                {filteredTeachers.length
                  ? `Mostrando ${filteredTeachers.length} de ${data.docentes.length} docentes`
                  : 'No se encontraron docentes con ese nombre.'}
              </p>
            )}
            <div className="profile-relative-grid profile-family-results">
              {filteredTeachers.map(({ teacher, index }) => (
                <TeacherCard
                  key={`${codigo}:${teacher.codigo}:${index}`}
                  plantel={codigo}
                  teacher={teacher}
                  token={token}
                  signOut={signOut}
                  teacherSearch={nombre}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
