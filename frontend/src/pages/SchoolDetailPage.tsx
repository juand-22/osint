import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  CODIGO_ANIO_LECTIVO_ACTUAL,
  fetchAniosLectivos,
  fetchCursosEstablecimiento,
  fetchDetalleEstablecimiento,
  UnauthorizedError,
  type AnioLectivo,
  type CursosEstablecimientoResponse,
  type DetalleEstablecimiento,
} from '../api'
import { Navbar } from '../components/Navbar'
import { ArrowLeftIcon, EyeIcon } from '../components/icons'
import { ProfileIcon } from '../components/profileIcons'
import { useAuth } from '../context/useAuth'

type LoadResult<T> = { key: string } & ({ data: T } | { error: string })

export function SchoolDetailPage() {
  const { codigo = '' } = useParams()
  const { state } = useLocation()
  type Origin = { to: string; state: unknown }
  const origins = state as { studentRecordOrigin?: Origin; personaOrigin?: Origin } | null
  const origin = origins?.studentRecordOrigin ?? origins?.personaOrigin
  const backLabel = origins?.studentRecordOrigin ? 'Volver al registro educativo'
    : origins?.personaOrigin ? 'Volver a la ficha' : 'Volver a unidades educativas'
  const [params, setParams] = useSearchParams()
  const { token, signOut } = useAuth()
  const [summary, setSummary] = useState<LoadResult<{ school: DetalleEstablecimiento; years: AnioLectivo[] }> | null>(null)
  const [courseResult, setCourseResult] = useState<LoadResult<CursosEstablecimientoResponse> | null>(null)
  const currentSummary = summary?.key === codigo ? summary : null
  const school = currentSummary && 'data' in currentSummary ? currentSummary.data.school : null
  const years = currentSummary && 'data' in currentSummary ? currentSummary.data.years : []
  const requestedYear = params.get('anio') ?? CODIGO_ANIO_LECTIVO_ACTUAL
  const selectedYear = years.find((year) => year.codigo === requestedYear)
    ?? years.find((year) => year.codigo === CODIGO_ANIO_LECTIVO_ACTUAL)
    ?? years.at(-1)
  const yearCode = selectedYear?.codigo
  const courseKey = `${codigo}:${yearCode ?? ''}`
  const currentCourses = courseResult?.key === courseKey ? courseResult : null
  const courseData = currentCourses && 'data' in currentCourses ? currentCourses.data : null

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [codigo])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetchDetalleEstablecimiento(codigo, token, controller.signal),
      fetchAniosLectivos(token, controller.signal),
    ]).then(([school, years]) => {
      if (!controller.signal.aborted) setSummary({ key: codigo, data: { school, years } })
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      if (cause instanceof UnauthorizedError) {
        signOut()
        return
      }
      setSummary({ key: codigo, error: cause instanceof Error ? cause.message : 'No se pudo cargar el plantel.' })
    })
    return () => controller.abort()
  }, [codigo, signOut, token])

  useEffect(() => {
    if (!yearCode) return
    const controller = new AbortController()
    fetchCursosEstablecimiento(codigo, yearCode, token, controller.signal).then((data) => {
      if (!controller.signal.aborted) setCourseResult({ key: courseKey, data })
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      if (cause instanceof UnauthorizedError) {
        signOut()
        return
      }
      setCourseResult({ key: courseKey, error: cause instanceof Error ? cause.message : 'No se pudieron cargar los cursos.' })
    })
    return () => controller.abort()
  }, [codigo, courseKey, signOut, token, yearCode])

  return (
    <div className="app-background">
      <Navbar />
      <main className="app profile-page education-detail">
        <div className="profile-page-actions">
          <Link
            className="button button-ghost"
            to={origin?.to ?? '/unidades-educativas'}
            state={origin ? origin.state : state}
          >
            <ArrowLeftIcon /> {backLabel}
          </Link>
        </div>
        <section className="panel profile-card education-detail__summary" aria-labelledby="school-detail-title">
          <header className="education-detail__heading">
            <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
            <div>
              {school && <span className="eyebrow">Unidad educativa</span>}
              <h1 id="school-detail-title">{school?.nombre || 'Unidad educativa'}</h1>
            </div>
          </header>
          {!currentSummary && <p className="profile-family-status" role="status">Cargando institución…</p>}
          {currentSummary && 'error' in currentSummary && <p role="alert">{currentSummary.error}</p>}
          {school && (
            <dl className="profile-fields education-detail__fields">
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="cedula" /></span>Código AMIE</dt>
                <dd className="mono">{school.amie || '—'}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="grupo" /></span>Estudiantes</dt>
                <dd>{courseData?.estudiantes.toLocaleString('es-EC') ?? '—'}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>Cursos</dt>
                <dd>{courseData?.cursos.length.toLocaleString('es-EC') ?? '—'}</dd>
              </div>
            </dl>
          )}
          {school && (
            <Link
              className="button button-primary education-detail__action"
              to={{
                pathname: `/unidades-educativas/${encodeURIComponent(codigo)}/docentes`,
                search: params.toString(),
              }}
              state={state}
            >
              <ProfileIcon name="grupo" /> Ver docentes
            </Link>
          )}
        </section>
        {school && (
          <section className="panel profile-card education-detail__classmates" aria-labelledby="school-courses-title">
            <div className="panel-heading school-courses__heading">
              <h2 id="school-courses-title">Cursos disponibles</h2>
              <div className="field school-courses__year">
                <label htmlFor="institution-year">Año lectivo</label>
                <select
                  id="institution-year"
                  value={yearCode ?? ''}
                  disabled={!years.length}
                  onChange={(event) => {
                    setCourseResult(null)
                    setParams({ anio: event.target.value }, { replace: true, state })
                  }}
                >
                  {!years.length && <option value="">Sin años disponibles</option>}
                  {years.map((year) => <option key={year.codigo} value={year.codigo}>{year.inicio}-{year.fin}</option>)}
                </select>
              </div>
            </div>
            <hr className="school-courses__divider" />
            {!yearCode ? <p>No hay años lectivos disponibles.</p> : !currentCourses ? (
              <p className="profile-family-status" role="status">Cargando cursos…</p>
            ) : 'error' in currentCourses ? (
              <p role="alert">{currentCourses.error}</p>
            ) : !currentCourses.data.cursos.length ? (
              <p role="status">No se encontraron cursos para este año lectivo.</p>
            ) : (
              <ul className="school-courses__list">
                {currentCourses.data.cursos.map((course, index) => (
                  <li className="profile-field school-course" key={`${course.grado}:${index}`}>
                    <header className="school-course__header">
                      <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
                      <h3>{course.grado}</h3>
                    </header>
                    {course.paralelos.length > 0 ? (
                      <div className="school-course__sections">
                        {course.paralelos.map((section, sectionIndex) => (
                          <div className="school-course__section" key={`${section.nombre}:${sectionIndex}`}>
                            <div className="school-course__section-info">
                              <span className="profile-field-icon"><ProfileIcon name="grupo" /></span>
                              <div className="school-course__section-text">
                                <strong>{/^paralelo\b/i.test(section.nombre) ? section.nombre.replace(/^paralelo/i, 'PARALELO') : `PARALELO ${section.nombre}`}</strong>
                                <span>Estudiantes: {section.estudiantes?.toLocaleString('es-EC') ?? '—'}</span>
                              </div>
                            </div>
                            {section.codigo ? (
                              <Link
                                className="button button-primary"
                                to={`/unidades-educativas/${encodeURIComponent(codigo)}/paralelos/${encodeURIComponent(section.codigo)}?anio=${encodeURIComponent(yearCode)}`}
                                state={state}
                              >
                                <EyeIcon /> Ver paralelo
                              </Link>
                            ) : (
                              <button type="button" className="button button-primary" disabled>
                                <EyeIcon /> Ver paralelo
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="school-course__empty">Sin paralelos registrados.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
