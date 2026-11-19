import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  CODIGO_ANIO_LECTIVO_ACTUAL,
  fetchAniosLectivos,
  fetchCursosEstablecimiento,
  fetchDetalleEstablecimiento,
  fetchSchoolSectionStudents,
  normalizeName,
  UnauthorizedError,
  type CursoEstablecimiento,
  type EstudianteParalelo,
} from '../api'
import { Navbar } from '../components/Navbar'
import { ArrowLeftIcon } from '../components/icons'
import { ProfileIcon } from '../components/profileIcons'
import { ClassmateCard } from '../components/StudentClassmates'
import { useAuth } from '../context/useAuth'

type SectionDetails = {
  school: string
  grade: string
  year: string
  section: CursoEstablecimiento['paralelos'][number]
}

type Result = { key: string } & ({ data: SectionDetails } | { error: string })

function SectionStudents({ school, section, year, token, signOut }: {
  school: string
  section: string
  year: string
  token: string | null
  signOut: () => void
}) {
  const [result, setResult] = useState<{ students: EstudianteParalelo[] } | { error: string } | null>(null)
  const [nombre, setNombre] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchSchoolSectionStudents(school, section, year, token, controller.signal)
      .then((students) => {
        if (!controller.signal.aborted) setResult({ students })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          signOut()
          return
        }
        setResult({ error: cause instanceof Error ? cause.message : 'No se pudo cargar la lista de estudiantes.' })
      })
    return () => controller.abort()
  }, [school, section, signOut, token, year])

  if (!result) return <p className="profile-family-status" role="status">Cargando estudiantes…</p>
  if ('error' in result) return <p className="profile-family-status" role="alert">{result.error}</p>
  if (!result.students.length) return <p className="profile-family-status">No se encontraron estudiantes en este paralelo.</p>

  const terms = normalizeName(nombre).split(/\s+/).filter(Boolean)
  const students = terms.length
    ? result.students.filter((student) => {
        const name = normalizeName(student.nombres)
        return terms.every((term) => name.includes(term))
      })
    : result.students

  return (
    <div className="profile-family-results">
      <div className={`field${terms.length ? ' field-active' : ''}`}>
        <label htmlFor="section-student-name">Buscar estudiante por nombre</label>
        <input
          id="section-student-name"
          type="search"
          value={nombre}
          onChange={(event) => setNombre(event.target.value)}
          placeholder="Nombre o apellido"
          autoComplete="off"
        />
      </div>
      {terms.length > 0 && (
        <p className="results-count" role="status">
          {students.length > 0
            ? `Mostrando ${students.length} de ${result.students.length} estudiantes`
            : 'No se encontraron estudiantes con ese nombre.'}
        </p>
      )}
      <div className="profile-relative-grid">
        {students.map((student) => (
          <ClassmateCard
            key={JSON.stringify([student.identificacion, student.nombres])}
            student={student}
            token={token}
            onUnauthorized={signOut}
          />
        ))}
      </div>
    </div>
  )
}

export function SchoolSectionPage() {
  const { codigo = '', paralelo = '' } = useParams()
  const [params] = useSearchParams()
  const { state } = useLocation()
  const { token, signOut } = useAuth()
  const year = params.get('anio') ?? CODIGO_ANIO_LECTIVO_ACTUAL
  const key = `${codigo}:${paralelo}:${year}`
  const [result, setResult] = useState<Result | null>(null)
  const current = result?.key === key ? result : null
  const detail = current && 'data' in current ? current.data : null

  useEffect(() => {
    window.scrollTo(0, 0)
    const controller = new AbortController()
    Promise.all([
      fetchDetalleEstablecimiento(codigo, token, controller.signal),
      fetchAniosLectivos(token, controller.signal),
      fetchCursosEstablecimiento(codigo, year, token, controller.signal),
    ]).then(([school, years, { cursos }]) => {
      if (controller.signal.aborted) return
      const course = cursos.find((item) => item.paralelos.some((section) => section.codigo === paralelo))
      const section = course?.paralelos.find((item) => item.codigo === paralelo)
      const period = years.find((item) => item.codigo === year)
      if (!course || !section || !period) {
        setResult({ key, error: 'No se encontró el paralelo para este plantel y año lectivo.' })
        return
      }
      setResult({
        key,
        data: { school: school.nombre, grade: course.grado, year: `${period.inicio}–${period.fin}`, section },
      })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof UnauthorizedError) {
        signOut()
        return
      }
      setResult({ key, error: error instanceof Error ? error.message : 'No se pudo cargar el paralelo.' })
    })
    return () => controller.abort()
  }, [codigo, key, paralelo, signOut, token, year])

  return (
    <div className="app-background">
      <Navbar />
      <main className="app profile-page education-detail">
        <div className="profile-page-actions">
          <Link
            className="button button-ghost"
            to={`/unidades-educativas/${encodeURIComponent(codigo)}?anio=${encodeURIComponent(year)}`}
            state={state}
          >
            <ArrowLeftIcon /> Volver a la institución
          </Link>
        </div>
        <section className="panel profile-card education-detail__summary" aria-labelledby="school-section-title">
          <header className="education-detail__heading">
            <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
            <div>
              {detail && <span className="eyebrow">Registro educativo</span>}
              <h1 id="school-section-title">{detail?.school ?? 'Detalle del paralelo'}</h1>
            </div>
          </header>
          {!current && (
            <p className="profile-family-status" role="status">
              <span className="spinner" aria-hidden="true" /> Cargando paralelo…
            </p>
          )}
          {current && 'error' in current && <p role="alert">{current.error}</p>}
          {detail && (
            <dl className="profile-fields education-detail__fields">
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="expedicion" /></span>Año lectivo</dt>
                <dd>{detail.year}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>Curso</dt>
                <dd>{detail.grade}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="grupo" /></span>Paralelo</dt>
                <dd>{detail.section.nombre}</dd>
              </div>
            </dl>
          )}
        </section>
        {detail && (
          <section className="panel profile-card education-detail__classmates" aria-labelledby="school-section-count">
            <header className="education-detail__heading">
              <span className="profile-field-icon"><ProfileIcon name="grupo" /></span>
              <h2 id="school-section-count">
                {detail.section.estudiantes.toLocaleString('es-EC')} {detail.section.estudiantes === 1 ? 'estudiante' : 'estudiantes'}
              </h2>
            </header>
            <SectionStudents
              key={JSON.stringify([key, token])}
              school={codigo}
              section={paralelo}
              year={year}
              token={token}
              signOut={signOut}
            />
          </section>
        )}
      </main>
    </div>
  )
}
