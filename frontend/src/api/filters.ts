import type { PersonaFilters } from './types'

export function normalizeName(value: string) {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').trim()
}

export const EMPTY_FILTERS: PersonaFilters = {
  cedula: '',
  provincia: '',
  nombre: '',
  edad: '',
}

export function filtersAreEqual(a: PersonaFilters, b: PersonaFilters) {
  return (
    a.cedula === b.cedula &&
    a.provincia === b.provincia &&
    a.nombre === b.nombre &&
    a.edad === b.edad
  )
}

export function hasActiveFilters(filters: PersonaFilters) {
  return !filtersAreEqual(filters, EMPTY_FILTERS)
}

export function countActiveFilters(filters: PersonaFilters) {
  const textFilters = [filters.cedula, filters.nombre, filters.edad].filter(
    (value) => value.trim() !== '',
  ).length

  return textFilters + (filters.provincia ? 1 : 0)
}
