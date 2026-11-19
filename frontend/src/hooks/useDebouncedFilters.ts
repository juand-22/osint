import { useEffect, useState } from 'react'
import { filtersAreEqual, type PersonaFilters } from '../api'

export function useDebouncedFilters(filters: PersonaFilters, delay = 320) {
  const [debounced, setDebounced] = useState(filters)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced((previous) =>
        filtersAreEqual(previous, filters) ? previous : filters,
      )
    }, delay)

    return () => window.clearTimeout(timer)
  }, [filters, delay])

  return debounced
}
