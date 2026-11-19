import { ArrowLeftIcon, ArrowRightIcon } from './icons'

type PaginationProps = {
  page: number
  totalPages: number
  totalCapped: boolean
  hasMore: boolean
  loading: boolean
  onPageChange: (page: number) => void
}

export function Pagination({ page, totalPages, totalCapped, hasMore, loading, onPageChange }: PaginationProps) {
  const visiblePages = Array.from({ length: Math.max(0, Math.min(totalPages, 5)) }, (_, index) => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4))
    return start + index
  })

  return (
    <nav className="pagination" aria-label="Paginación de resultados" aria-busy={loading}>
      <button
        type="button"
        className="button button-ghost pagination-step"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1 || loading}
      ><ArrowLeftIcon />Anterior</button>

      <div className="pagination-pages" aria-label="Seleccionar página">
        {visiblePages.map((pageNumber) => (
          <button
            type="button"
            key={pageNumber}
            className={`pagination-page${pageNumber === page ? ' is-current' : ''}`}
            aria-label={`Página ${pageNumber}`}
            aria-current={pageNumber === page ? 'page' : undefined}
            disabled={loading}
            onClick={() => onPageChange(pageNumber)}
          >{pageNumber}</button>
        ))}
        {totalCapped && hasMore && <span className="pagination-ellipsis" aria-label="Hay más páginas">…</span>}
      </div>

      <span className="pagination-info" aria-live="polite">
        Página <strong>{page}</strong>{totalCapped ? ' en adelante' : ` de ${totalPages}`}
      </span>

      <button
        type="button"
        className="button button-ghost pagination-step"
        onClick={() => onPageChange(page + 1)}
        disabled={!hasMore || loading}
      >Siguiente<ArrowRightIcon /></button>
    </nav>
  )
}
