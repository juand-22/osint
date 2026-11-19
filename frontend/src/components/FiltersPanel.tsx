import { PROVINCIAS, type PersonaFilters } from '../api'
import { TrashIcon } from './icons'

type FiltersPanelProps = {
  filters: PersonaFilters
  activeFilterCount: number
  filtering: boolean
  onChange: <K extends keyof PersonaFilters>(
    key: K,
    value: PersonaFilters[K],
  ) => void
  onClear: () => void
}

export function FiltersPanel({
  filters,
  activeFilterCount,
  filtering,
  onChange,
  onClear,
}: FiltersPanelProps) {
  return (
    <section
      className={`panel filters-panel ${filtering ? 'is-filtering' : ''}`}
      aria-labelledby="filters-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="filters-title">Filtros de búsqueda</h2>
          <p>Los resultados se actualizan mientras escribes.</p>
        </div>
        <div className="panel-actions">
          {activeFilterCount > 0 && (
            <span className="filter-count">
              {activeFilterCount} {activeFilterCount === 1 ? 'activo' : 'activos'}
            </span>
          )}
          <button
            type="button"
            className="button button-ghost"
            onClick={onClear}
            disabled={activeFilterCount === 0}
          >
            <TrashIcon />

            Limpiar
          </button>
        </div>
      </div>

      <div className="filter-grid">
        <div className={`field ${filters.cedula ? 'field-active' : ''}`}>
          <label htmlFor="cedula">Cédula</label>
          <input
            id="cedula"
            value={filters.cedula}
            onChange={(event) => onChange('cedula', event.target.value)}
            placeholder="Ej. 1351672413"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        <div className={`field ${filters.nombre ? 'field-active' : ''}`}>
          <label htmlFor="nombre">Nombre</label>
          <input
            id="nombre"
            value={filters.nombre}
            onChange={(event) => onChange('nombre', event.target.value)}
            placeholder="Ej. PADILLA"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        <div className={`field ${filters.edad.trim() ? 'field-active' : ''}`}>
          <label htmlFor="edad">Edad</label>
          <input
            id="edad"
            value={filters.edad}
            onChange={(event) => onChange('edad', event.target.value)}
            placeholder="Ej. 20 o 17-20"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        <div className={`field ${filters.provincia ? 'field-active' : ''}`}>
          <label htmlFor="provincia">Provincia</label>
          <select
            id="provincia"
            value={filters.provincia}
            onChange={(event) => onChange('provincia', event.target.value)}
          >
            <option value="">Todas</option>
            {PROVINCIAS.map((provincia) => (
              <option key={provincia.codigo} value={provincia.codigo}>
                {provincia.codigo} · {provincia.nombre}
              </option>
            ))}
            <option value="30">30 - Extranjeros</option>
          </select>
        </div>
      </div>
    </section>
  )
}
