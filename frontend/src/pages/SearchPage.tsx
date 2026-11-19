import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  countActiveFilters,
  EMPTY_FILTERS,
  EMPTY_RESULT,
  fetchHealth,
  fetchPersonaPreview,
  fetchPersonas,
  filtersAreEqual,
  PAGE_SIZES,
  PROVINCIAS,
  UnauthorizedError,
  type PersonaFilters,
  type PersonaResumen,
  type PersonaVistaPrevia,
  type PersonasResponse,
} from '../api'
import { AlertIcon, CopyIcon, RefreshIcon, SearchIcon, TrashIcon } from '../components/icons'
import { FiltersPanel } from '../components/FiltersPanel'
import { Navbar } from '../components/Navbar'
import { Pagination } from '../components/Pagination'
import { PersonaDrawer } from '../components/PersonaDrawer'
import { ResultsTable } from '../components/ResultsTable'
import { useAuth } from '../context/useAuth'
import { useDebouncedFilters } from '../hooks/useDebouncedFilters'
import { SearchNavigation } from '../components/SearchNavigation'
import { useLazyPersonaImage } from '../hooks/useLazyPersonaImage'
import { copyToClipboard } from '../lib/clipboard'

type Query = {
  filters: PersonaFilters
  page: number
}

type SearchRouteState = {
  restoreScrollY?: number
  restorePersonaCedula?: string
}

function parseSearchState(params: URLSearchParams) {
  const parsedPageSize = Number(params.get('page_size'))
  const pageSize = PAGE_SIZES.includes(parsedPageSize) ? parsedPageSize : 50
  const pageValue = Number(params.get('page'))

  return {
    filters: {
      cedula: params.get('cedula') ?? '',
      provincia: PROVINCIAS.some(
        (provincia) => provincia.codigo === params.get('provincia'),
      )
        ? params.get('provincia') ?? ''
        : '',
      nombre: params.get('nombre') ?? '',
      edad: params.get('edad') ?? '',
    },
    page: Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1,
    pageSize,
  }
}

function buildSearchParams(
  filters: PersonaFilters,
  page: number,
  pageSize: number,
) {
  const params = new URLSearchParams()
  if (filters.cedula.trim()) params.set('cedula', filters.cedula)
  if (filters.provincia) params.set('provincia', filters.provincia)
  if (filters.nombre.trim()) params.set('nombre', filters.nombre)
  if (filters.edad.trim()) params.set('edad', filters.edad)
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  return params
}

export function SearchPage() {
  const { token, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = location.state as SearchRouteState | null
  const [searchParams, setSearchParams] = useSearchParams()
  const [initialSearch] = useState(() => parseSearchState(searchParams))

  const [filters, setFilters] = useState<PersonaFilters>(initialSearch.filters)
  const [pageSize, setPageSize] = useState(initialSearch.pageSize)
  const [query, setQuery] = useState<Query>({
    filters: initialSearch.filters,
    page: initialSearch.page,
  })
  const [result, setResult] = useState<PersonasResponse>(EMPTY_RESULT)
  const [loading, setLoading] = useState(
    () => countActiveFilters(initialSearch.filters) > 0,
  )
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<PersonaResumen | null>(null)
  const [detail, setDetail] = useState<PersonaVistaPrevia | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'error'>('idle')
  const copyTimer = useRef<number | null>(null)
  const restoredScroll = useRef(false)
  const restoredPersona = useRef(false)
  const tableTop = useRef<HTMLElement>(null)
  const restoreScrollY =
    typeof routeState?.restoreScrollY === 'number'
      ? routeState.restoreScrollY
      : null
  const restorePersonaCedula =
    typeof routeState?.restorePersonaCedula === 'string'
      ? routeState.restorePersonaCedula
      : null

  const endSession = useCallback(() => {
    signOut()
    setSelected(null)
    setDetail(null)
    setDetailError(null)
    setResult(EMPTY_RESULT)
    setError(null)
    setLoading(false)
  }, [signOut])

  const selectedCedula = selected?.cedula.trim() ?? ''
  const lookupCedula = /^\d{9,10}$/.test(selectedCedula)
    ? selectedCedula.padStart(10, '0')
    : null
  const detailPhoto = useLazyPersonaImage(
    lookupCedula,
    token,
    `drawer:${lookupCedula ?? ''}`,
    endSession,
  )
  const showDetailPhoto = detailPhoto.showPhoto

  const openDetails = useCallback((persona: PersonaResumen) => {
    setDetail(null)
    setDetailError(null)
    setSelected(persona)
  }, [])

  useEffect(() => {
    if (selected) void showDetailPhoto()
  }, [selected, showDetailPhoto])

  const closeDetails = useCallback(() => {
    setSelected(null)
    setDetail(null)
    setDetailError(null)
  }, [])

  const openFullProfile = useCallback((persona: PersonaResumen) => {
    const page = filtersAreEqual(filters, query.filters) ? query.page : 1
    const params = buildSearchParams(filters, page, pageSize)
    const returnTo = `${location.pathname}?${params.toString()}`
    navigate(`/persona/${encodeURIComponent(persona.cedula.trim())}`, {
      state: {
        returnTo,
        returnScrollY: window.scrollY,
        returnPersonaCedula: persona.cedula,
      },
    })
  }, [filters, location.pathname, navigate, pageSize, query.filters, query.page])

  const debouncedFilters = useDebouncedFilters(filters)

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    setQuery((previous) => {
      if (
        previous.page === 1 &&
        filtersAreEqual(previous.filters, debouncedFilters)
      ) {
        return previous
      }
      return { filters: debouncedFilters, page: 1 }
    })
  }, [debouncedFilters])

  useEffect(() => {
    const page = filtersAreEqual(filters, query.filters) ? query.page : 1
    const nextParams = buildSearchParams(filters, page, pageSize)
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [
    filters,
    pageSize,
    query.filters,
    query.page,
    searchParams,
    setSearchParams,
  ])

  useLayoutEffect(() => {
    if (restoreScrollY === null || loading || restoredScroll.current) return
    window.scrollTo(0, restoreScrollY)
    restoredScroll.current = true
  }, [loading, restoreScrollY, result.data.length])

  useEffect(() => {
    if (loading || restorePersonaCedula === null || restoredPersona.current) return
    restoredPersona.current = true
    const persona = result.data.find((item) => item.cedula === restorePersonaCedula)
    if (persona) setSelected(persona)
  }, [loading, restorePersonaCedula, result.data])

  useEffect(() => {
    if (countActiveFilters(query.filters) === 0) return

    const controller = new AbortController()
    let active = true

    setLoading(true)
    setError(null)

    fetchPersonas(query.filters, query.page, pageSize, token, controller.signal)
      .then((response) => {
        if (!active) return
        setResult(response)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        const message =
          cause instanceof Error ? cause.message : 'Ocurrió un error inesperado.'
        setError(message)
        setResult((previous) => ({
          ...previous,
          data: [],
          total: 0,
          total_capped: false,
          total_pages: 0,
          has_more: false,
        }))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [query, pageSize, reloadKey, token, endSession])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    fetchHealth(token, controller.signal).catch((cause: unknown) => {
      if (!active || controller.signal.aborted) return
      if (cause instanceof UnauthorizedError) {
        endSession()
      }
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [reloadKey, token, endSession])

  useEffect(() => {
    if (!selected) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeDetails()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [selected, closeDetails])

  useEffect(() => {
    if (!lookupCedula) return

    const controller = new AbortController()

    fetchPersonaPreview(lookupCedula, token, controller.signal)
      .then((persona) => {
        if (!controller.signal.aborted) setDetail(persona)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          endSession()
          return
        }
        setDetailError(
          cause instanceof Error ? cause.message : 'No se pudo consultar la ficha de la persona.',
        )
      })

    return () => controller.abort()
  }, [endSession, lookupCedula, token])

  function updateFilter<K extends keyof PersonaFilters>(
    key: K,
    value: PersonaFilters[K],
  ) {
    const nextFilters = { ...filters, [key]: value }
    setFilters(nextFilters)

    if (countActiveFilters(nextFilters) === 0) {
      setQuery({ filters: EMPTY_FILTERS, page: 1 })
      setResult(EMPTY_RESULT)
      setError(null)
      setLoading(false)
    }
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
    setQuery({ filters: EMPTY_FILTERS, page: 1 })
    setResult(EMPTY_RESULT)
    setError(null)
    setLoading(false)
  }

  function goToPage(page: number) {
    setQuery((previous) => ({ ...previous, page }))
    tableTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function changePageSize(value: number) {
    setPageSize(value)
    setQuery((previous) => ({ ...previous, page: 1 }))
  }

  async function copyPageNames() {
    const names = result.data
      .map((persona) => persona.nombre.trim())
      .filter((name) => name !== '')

    if (names.length === 0) return

    const copied = await copyToClipboard(names.join('\n'))

    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current)
    }
    setCopyState(copied ? 'ok' : 'error')
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2200)
  }

  const activeFilterCount = countActiveFilters(filters)
  const hasActiveFilters = activeFilterCount > 0
  const filterPending = !filtersAreEqual(filters, debouncedFilters)
  const filtering =
    filterPending || !filtersAreEqual(filters, query.filters) || loading
  const showInitialSkeleton =
    hasActiveFilters && filtering && result.data.length === 0 && !error
  const hasResults = hasActiveFilters && result.data.length > 0
  const resultRangeStart = hasResults ? (query.page - 1) * pageSize + 1 : 0
  const resultRangeEnd = hasResults ? resultRangeStart + result.data.length - 1 : 0

  return (
    <div className="app-background">
      <Navbar />

      <main className="app search-app">
        <SearchNavigation />
        <FiltersPanel
          filters={filters}
          activeFilterCount={activeFilterCount}
          filtering={filtering}
          onChange={updateFilter}
          onClear={clearFilters}
        />

        <section
          className={`panel results-panel ${filtering ? 'is-filtering' : ''}`}
          aria-labelledby="results-title"
          ref={tableTop}
          aria-busy={filtering}
        >
          <div className="panel-heading results-heading">
            <div>
              <h2 id="results-title">
                Resultados
                {loading && (
                  <span className="live-indicator">
                    <span className="spinner" />
                    Buscando
                  </span>
                )}
              </h2>
              {hasActiveFilters && (
                <p className="results-count" role="status" aria-live="polite" aria-atomic="true">
                  {error
                    ? 'No fue posible obtener los datos.'
                    : hasResults
                      ? `Mostrando ${resultRangeStart.toLocaleString('es-EC')}–${resultRangeEnd.toLocaleString('es-EC')} de ${result.total.toLocaleString('es-EC')}${result.total_capped ? '+' : ''} ${result.total === 1 ? 'persona' : 'personas'}`
                      : `${result.total.toLocaleString('es-EC')} ${result.total === 1 ? 'persona encontrada' : 'personas encontradas'}`}
                </p>
              )}
            </div>

            <div className="results-actions">
              <button
                type="button"
                className={`button button-copy ${
                  copyState === 'ok' ? 'is-copied' : ''
                }`}
                onClick={copyPageNames}
                disabled={loading || !hasResults}
                title="Copia los nombres de esta página, uno por línea"
              >
                <CopyIcon />
                <span>
                  {copyState === 'ok'
                    ? 'Copiado'
                    : copyState === 'error'
                      ? 'No se pudo copiar'
                      : 'Copiar nombres'}
                </span>
              </button>

              <div className="page-size">
                <label htmlFor="page-size">Por página</label>
                <select
                  id="page-size"
                  value={pageSize}
                  onChange={(event) => changePageSize(Number(event.target.value))}
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {!hasActiveFilters ? (
            <div className="state state-empty" role="status" aria-live="polite">
              <div className="state-icon" aria-hidden="true">
                <SearchIcon />
              </div>
              <h3>Ingresa datos para filtrar</h3>
              <p>Escribe un criterio de búsqueda para consultar resultados.</p>
            </div>
          ) : error ? (
            <div className="state state-error" role="alert">
              <div className="state-icon">
                <AlertIcon />
              </div>
              <h3>Error de conexión</h3>
              <p>{error}</p>
              <button
                type="button"
                className="button button-primary"
                onClick={() => setReloadKey((key) => key + 1)}
              ><RefreshIcon />

                Reintentar
              </button>
            </div>
          ) : showInitialSkeleton ? (
            <div className="skeleton-list" role="status" aria-live="polite" aria-label="Cargando resultados">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="skeleton-row" key={index}>
                  <span className="skeleton skeleton-avatar" />
                  <span className="skeleton skeleton-line" />
                  <span className="skeleton skeleton-line short" />
                  <span className="skeleton skeleton-line tiny" />
                </div>
              ))}
            </div>
          ) : !hasResults ? (
            <div className="state state-empty" role="status" aria-live="polite">
              <div className="state-icon">
                <SearchIcon />
              </div>
              <h3>Sin resultados</h3>
              <p>
                Prueba con otros filtros o revisa los datos ingresados.
              </p>
              <button
                type="button"
                className="button button-ghost"
                onClick={clearFilters}
              ><TrashIcon />

                Limpiar filtros
              </button>
            </div>
          ) : (
            <ResultsTable
              personas={result.data}
              filtering={loading}
              onSelect={openDetails}
            />
          )}

          {hasActiveFilters &&
            !error &&
            (result.total_pages > 0 || result.has_more) && (
              <Pagination
                page={query.page}
                totalPages={result.total_pages}
                totalCapped={result.total_capped}
                hasMore={result.has_more}
                loading={loading}
                onPageChange={goToPage}
              />
            )}
        </section>

        <footer className="footer">
          <span>OSINT · Consulta local de personas</span>
          <span>Datos consultados en vivo</span>
        </footer>

        {selected && (
          <PersonaDrawer
            persona={selected}
            detail={detail}
            detailLoading={Boolean(lookupCedula && !detail && !detailError)}
            canOpenFullProfile={Boolean(lookupCedula)}
            detailError={detailError}
            imageURL={detailPhoto.imageURL}
            imageLoading={detailPhoto.isLoading}
            imageError={detailPhoto.error}
            onRetryPhoto={() => void detailPhoto.showPhoto(true)}
            onFullProfile={openFullProfile}
            onClose={closeDetails}
          />
        )}
      </main>
    </div>
  )
}
