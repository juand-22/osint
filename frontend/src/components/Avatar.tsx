import { useState } from 'react'
import type { Persona } from '../api'

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return `${parts[0][0]}${parts[1]?.[0] ?? ''}`.toUpperCase()
}

export function Avatar({
  persona,
  name,
  imageURL,
  onShowPhoto,
  loading = false,
  photoError = null,
  unavailable = false,
  size = 'md',
}: {
  persona?: Persona
  name?: string
  imageURL?: string
  onShowPhoto?: (force?: boolean) => void
  loading?: boolean
  photoError?: string | null
  unavailable?: boolean
  size?: 'md' | 'xl'
}) {
  const [imageFailedURL, setImageFailedURL] = useState<string | null>(null)
  const displayName = name ?? persona?.nombre ?? ''
  const imageHasFailed = Boolean(imageURL && imageFailedURL === imageURL)
  const failed = Boolean(photoError || imageHasFailed)
  const hint = loading
    ? 'Cargando foto…'
    : failed
      ? 'Error al cargar · Reintentar'
      : unavailable || !onShowPhoto
        ? 'Foto no disponible'
        : 'Clic para mostrar foto'

  if (!imageURL || imageHasFailed) {
    if (onShowPhoto && !unavailable) {
      return (
        <button
          type="button"
          className={`avatar avatar-placeholder avatar-trigger avatar-${size}`}
          onClick={(event) => {
            event.stopPropagation()
            onShowPhoto(imageHasFailed)
          }}
          onKeyDown={(event) => event.stopPropagation()}
          disabled={loading}
          title={hint}
          aria-label={`${hint} de ${displayName}`}
          aria-busy={loading}
        >
          <span className="avatar-placeholder-content" aria-hidden="true">
            {initials(displayName)}
          </span>
          <span className="avatar-hint">{hint}</span>
        </button>
      )
    }

    return (
      <span
        className={`avatar avatar-fallback avatar-${size}`}
        role="img"
        aria-label={`${hint} de ${displayName}`}
        title={hint}
      >
        {initials(displayName)}
      </span>
    )
  }

  return (
    <img
      className={`avatar avatar-${size}`}
      src={imageURL}
      alt={`Fotografía de ${displayName}`}
      loading="lazy"
      decoding="async"
      onError={() => setImageFailedURL(imageURL)}
    />
  )
}
