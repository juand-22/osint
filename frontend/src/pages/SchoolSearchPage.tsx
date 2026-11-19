import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  fetchEstablecimientos,
  UnauthorizedError,
  type EstablecimientosResponse,
} from '../api'
import { Navbar } from '../components/Navbar'
import { SearchNavigation } from '../components/SearchNavigation'
import { AlertIcon, EyeIcon, RefreshIcon, SearchIcon, TrashIcon } from '../components/icons'
import { ProfileIcon } from '../components/profileIcons'
import { useAuth } from '../context/useAuth'

export function SchoolSearchPage() {
  const { token, signOut } = useAuth()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [nombre, setNombre] = useState(typeof state?.schoolSearch === 'string' ? state.schoolSearch : '')
  const [result, setResult] = useState<EstablecimientosResponse | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const term = nombre.trim()
  const canSearch = term !== ''

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (!canSearch) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      fetchEstablecimientos(term, token, controller.signal).then((data) => {
        if (controller.signal.aborted) return
        setResult(data)
        setError('')
      }).catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          signOut()
          return
        }
        setResult(null)
        setError(cause instanceof Error ? cause.message : 'No se pudo completar la búsqueda.')
      })
    }, 320)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [canSearch, retry, signOut, term, token])

  function changeNombre(value: string) {
    if (value.trim() !== term) {
      setResult(null)
      setError('')
    }
    setNombre(value)
  }

  return (
    <div className="app-background">
      <Navbar />
      <main className="app school-search">
        <SearchNavigation />
        <section className="panel filters-panel" aria-labelledby="school-search-title">
          <div className="panel-heading">
            <div>
              <h2 id="school-search-title">Filtros de búsqueda</h2>
              <p>Los resultados se actualizan mientras escribes.</p>
            </div>
            <div className="panel-actions">
              {canSearch && <span className="filter-count">1 activo</span>}
              <button type="button" className="button button-ghost" disabled={!nombre} onClick={() => changeNombre('')}>
                <TrashIcon /> Limpiar
              </button>
            </div>
          </div>
          <div className="filter-grid school-search__form">
            <div className={`field${canSearch ? ' field-active' : ''}`}>
              <label htmlFor="school-name">Nombre del plantel</label>
              <input id="school-name" type="search" value={nombre} maxLength={120} onChange={(event) => changeNombre(event.target.value)} placeholder="Escribe el nombre del plantel" />
            </div>
          </div>
        </section>

        <section className="panel results-panel" aria-labelledby="school-results-title">
          <div className="panel-heading results-heading">
            <div>
              <h2 id="school-results-title">Resultados</h2>
              {Boolean(result?.resultados.length) && (
                <p className="results-count" role="status">
                  {result?.hayMas
                    ? 'Mostrando los primeros 50 resultados'
                    : `${result?.resultados.length} ${result?.resultados.length === 1 ? 'resultado' : 'resultados'}`}
                </p>
              )}
            </div>
          </div>
          {error ? (
            <div className="state state-error" role="alert">
              <div className="state-icon"><AlertIcon /></div>
              <h3>No se pudo completar la búsqueda</h3>
              <p>{error}</p>
              <button type="button" className="button button-primary" onClick={() => {
                setError('')
                setRetry((attempt) => attempt + 1)
              }}><RefreshIcon /> Reintentar</button>
            </div>
          ) : !canSearch || (result && !result.resultados.length) ? (
            <div className="state state-empty" role="status">
              <div className="state-icon"><SearchIcon /></div>
              <h3>{canSearch ? 'Sin resultados' : 'Ingresa datos para filtrar'}</h3>
              <p>{canSearch ? 'Prueba con otro nombre de plantel.' : 'Escribe el nombre de un plantel para buscar.'}</p>
            </div>
          ) : !result ? (
            <div className="skeleton-list" role="status" aria-label="Buscando unidades educativas">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="skeleton-row" key={index} aria-hidden="true">
                  <span className="skeleton skeleton-avatar" />
                  <span className="skeleton skeleton-line" />
                  <span className="skeleton skeleton-line short" />
                  <span className="skeleton skeleton-line tiny" />
                </div>
              ))}
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="results-table school-results-table">
                <caption className="sr-only">Unidades educativas encontradas</caption>
                <thead>
                  <tr>
                    <th scope="col">Unidad educativa</th>
                    <th scope="col" className="school-results-table__count">Estudiantes 2026–2027</th>
                    <th scope="col" className="school-results-table__count">Docentes</th>
                    <th scope="col" className="actions-column">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {result.resultados.map((school, index) => {
                    const destination = `/unidades-educativas/${encodeURIComponent(school.codigo)}`
                    const returnState = { schoolSearch: nombre }
                    return (
                    <tr key={`${school.codigo}:${index}`} onClick={() => navigate(destination, { state: returnState })}>
                      <td data-label="Unidad educativa">
                        <div className="person-cell">
                          <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
                          <div className="person-info"><strong>{school.nombre}</strong></div>
                        </div>
                      </td>
                      <td data-label="Estudiantes 2026–2027" className="school-results-table__count">
                        <span className="mono">{school.estudiantesActuales?.toLocaleString('es-EC') ?? '—'}</span>
                      </td>
                      <td data-label="Docentes" className="school-results-table__count">
                        <span className="mono">{school.docentes?.toLocaleString('es-EC') ?? '—'}</span>
                      </td>
                      <td className="actions-column" data-label="Detalle">
                        <Link
                          className="button button-small"
                          to={destination}
                          state={returnState}
                          aria-label={`Ver institución: ${school.nombre}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <EyeIcon /> Ver institución
                        </Link>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
