import { useMemo, useState } from 'react'
import type { PersonaResumen } from '../api'
import { Avatar } from './Avatar'
import { EyeIcon } from './icons'

type SortKey = 'nombre' | 'cedula' | 'direccion'
type SortDirection = 'asc' | 'desc'

type ResultsTableProps = {
  personas: PersonaResumen[]
  filtering: boolean
  onSelect: (persona: PersonaResumen) => void
}

export function ResultsTable({ personas, filtering, onSelect }: ResultsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('nombre')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  const sortedPersonas = useMemo(() => {
    const values: Record<SortKey, (persona: PersonaResumen) => string> = {
      nombre: (persona) => persona.nombre,
      cedula: (persona) => persona.cedula,
      direccion: (persona) => persona.direccion,
    }
    const occurrences = new Map<string, number>()
    const rows = personas.map((persona) => {
      const occurrence = occurrences.get(persona.cedula) ?? 0
      occurrences.set(persona.cedula, occurrence + 1)
      const key = occurrence === 0 ? persona.cedula : `${persona.cedula}:${occurrence}`
      return { persona, key }
    })
    return rows.sort(({ persona: left }, { persona: right }) => {
      const order = values[sortKey](left).localeCompare(values[sortKey](right), 'es', {
        numeric: true,
        sensitivity: 'base',
      })
      return sortDirection === 'asc' ? order : -order
    })
  }, [personas, sortDirection, sortKey])

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
      return
    }
    setSortKey(key)
    setSortDirection('asc')
  }

  function sortHeader(label: string, key: SortKey) {
    const current = sortKey === key
    const direction = current ? sortDirection : undefined
    const iconPath = !current
      ? 'M6 14V4m0 0L3.5 6.5M6 4l2.5 2.5M12 4v10m0 0 2.5-2.5M12 14 9.5 11.5'
      : sortDirection === 'asc'
        ? 'M9 16V5m0 0L5.5 8.5M9 5l3.5 3.5'
        : 'M9 4v11m0 0 3.5-3.5M9 15l-3.5-3.5'
    return (
      <th scope="col" aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}>
        <button
          type="button"
          className="table-sort"
          onClick={() => toggleSort(key)}
          aria-label={`Ordenar por ${label}${current ? `, actualmente ${sortDirection === 'asc' ? 'ascendente' : 'descendente'}` : ''}`}
        >
          {label}
          <svg className={`table-sort__icon${current ? ' is-active' : ''}`} viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path d={iconPath} />
          </svg>
        </button>
      </th>
    )
  }

  return (
    <div className={`table-wrapper ${filtering ? 'is-refreshing' : ''}`}>
      <table className="results-table">
        <caption className="sr-only">Personas encontradas. Selecciona una fila o abre su ficha.</caption>
        <thead>
          <tr>
            {sortHeader('Persona', 'nombre')}
            {sortHeader('Cédula', 'cedula')}
            {sortHeader('Lugar de nacimiento', 'direccion')}
            <th scope="col" className="actions-column">Detalle</th>
          </tr>
        </thead>
        <tbody>
          {sortedPersonas.map(({ persona, key }, index) => (
            <tr
              key={key}
              style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}
              onClick={() => onSelect(persona)}
              tabIndex={0}
              aria-label={`Abrir ficha de ${persona.nombre || 'persona sin nombre'}`}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(persona)
                }
              }}
            >
              <td data-label="Persona">
                <div className="person-cell">
                  <Avatar name={persona.nombre} />
                  <div className="person-info"><strong>{persona.nombre || 'Sin nombre'}</strong></div>
                </div>
              </td>
              <td data-label="Cédula" className="mono">{persona.cedula || '—'}</td>
              <td data-label="Lugar de nacimiento" className="address-cell">{persona.direccion || '—'}</td>
              <td data-label="Detalle" className="actions-column">
                <button
                  type="button"
                  className="button button-small"
                  aria-label={`Ver ficha de ${persona.nombre || 'persona sin nombre'}`}
                  onClick={(event) => { event.stopPropagation(); onSelect(persona) }}
                ><EyeIcon />Ver ficha</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
