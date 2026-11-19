import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { PersonaResumen, PersonaVistaPrevia } from '../api'
import { CloseIcon, EyeIcon } from './icons'
import { PersonaIdentityCard } from './PersonaIdentityCard'

type PersonaDrawerProps = {
  persona: PersonaResumen
  detail: PersonaVistaPrevia | null
  detailLoading: boolean
  canOpenFullProfile: boolean
  detailError: string | null
  imageURL: string | null
  imageLoading: boolean
  imageError?: string | null
  onRetryPhoto: () => void
  onFullProfile: (persona: PersonaResumen) => void
  onClose: () => void
}

export function PersonaDrawer({
  persona,
  detail,
  detailLoading,
  canOpenFullProfile,
  detailError,
  imageURL,
  imageLoading,
  imageError,
  onRetryPhoto,
  onFullProfile,
  onClose,
}: PersonaDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const drawer = drawerRef.current
    if (!drawer) return

    const focusable = () => Array.from(drawer.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ))
    focusable()[0]?.focus()

    function trapFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return
      const items = focusable()
      if (items.length === 0) {
        event.preventDefault()
        drawer?.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', trapFocus)
    return () => {
      document.removeEventListener('keydown', trapFocus)
      previouslyFocused?.focus()
    }
  }, [])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className="overlay" role="presentation" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        ref={drawerRef}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <span className="drawer-kicker">Ficha de persona</span>
          <button
            type="button"
            className="close-button"
            onClick={onClose}
            aria-label="Cerrar ficha"
          ><CloseIcon /></button>
        </div>

        <PersonaIdentityCard
          persona={{ ...persona, ...detail }}
          imageURL={imageURL}
          imageLoading={imageLoading}
          imageError={imageError}
          onRetryPhoto={onRetryPhoto}
        />

        {detailLoading && <p role="status">Cargando datos de la ficha…</p>}
        {detailError && <p className="civil-error" role="status">{detailError}</p>}

        <dl className="detail-list">
          <div>
            <dt>Cédula</dt>
            <dd className="mono">{persona.cedula || '—'}</dd>
          </div>

          <div>
            <dt>Individual dactilar</dt>
            <dd className="mono">{detail?.individual_dactilar || '—'}</dd>
          </div>

          <div>
            <dt>Fecha de expedición</dt>
            <dd className="mono">
              {detail?.fecha_expedicion || '—'}
            </dd>
          </div>

          <div>
            <dt>Fecha de nacimiento</dt>
            <dd className="mono">
              {detail?.fecha_nacimiento || '—'}
            </dd>
          </div>

          <div>
            <dt>Madre</dt>
            <dd>{detail?.nombre_madre || '—'}</dd>
          </div>

          <div>
            <dt>Padre</dt>
            <dd>{detail?.nombre_padre || '—'}</dd>
          </div>
        </dl>


        <button
          type="button"
          className="button button-primary drawer-link"
          disabled={!canOpenFullProfile}
          title={
            canOpenFullProfile
              ? undefined
              : 'No hay una cédula válida para abrir la ficha.'
          }
          onClick={() => onFullProfile(persona)}
        ><EyeIcon />Ver ficha completa</button>
      </aside>
    </div>,
    document.body,
  )
}
