import { useState } from 'react'
import type { Persona, PersonaResumen } from '../api'

function displayValue(value?: string | null) {
  return value?.trim() || '—'
}

function initials(value: string) {
  return value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

export function PersonaIdentityCard({
  persona,
  imageURL,
  imageLoading,
  imageError,
  onRetryPhoto,
}: {
  persona: PersonaResumen & Partial<Pick<Persona, 'fecha_nacimiento' | 'sexo' | 'nacionalidad'>>
  imageURL: string | null
  imageLoading: boolean
  imageError?: string | null
  onRetryPhoto?: () => void
}) {
  const [failedImageURL, setFailedImageURL] = useState<string | null>(null)
  const fullName = displayValue(persona.nombre)
  const birthDate = displayValue(persona.fecha_nacimiento)
  const birthplace = displayValue(persona.direccion)
  const photoFailed = Boolean(imageError || (imageURL && failedImageURL === imageURL))

  return (
    <div className="persona-id-wrap">
      <section className="persona-id" aria-label={`Representación visual de la ficha de ${fullName}`}>
        <div className="persona-id__watermark" aria-hidden="true" />
        <header className="persona-id__header">
          <span className="persona-id__flag" aria-hidden="true">
            <span className="persona-id__flag-bands"><i /><i /><i /></span>
            <svg viewBox="0 0 64 78" focusable="false">
              <path d="M31 20 6 12 19 24 4 23l24 13 4-4 4 4 24-13-15 1 13-12-25 8Z" fill="#58372c" stroke="#35251f" strokeWidth="1.4" />
              <path d="m8 13 15 8m-12-3 14 7m29-12-15 8m12-3-14 7" stroke="#9a6a4f" strokeWidth="1.2" />
              <path d="M25 18c1-5 4-7 7-7s6 2 7 7l-3 7h-8l-3-7Z" fill="#f1ead9" stroke="#49362f" strokeWidth="1.2" />
              <path d="m29 12 1-5 3 3 3-4 1 7-4 3-4-1Z" fill="#6f4636" stroke="#35251f" strokeWidth="1" />
              <path d="M30 15h4l2 3-4 2-4-2 2-3Z" fill="#d5a56b" />
              <path d="m29 19 3 3 3-3 2 10-5 5-5-5 2-10Z" fill="#56372d" />
              <path d="M10 34 21 29l7 8-6 25-10-5-2-23Zm44 0-11-5-7 8 6 25 10-5 2-23Z" fill="#f0cb38" stroke="#8d7130" strokeWidth="1.2" />
              <path d="m13 39 12 4-4 18-8-4V39Zm38 0-12 4 4 18 8-4V39Z" fill="#225e9a" />
              <path d="m14 53 9 5-2 5-7-3v-7Zm36 0-9 5 2 5 7-3v-7Z" fill="#d8323f" />
              <ellipse cx="32" cy="46" rx="12" ry="17" fill="#dfc582" stroke="#896b37" strokeWidth="1.5" />
              <ellipse cx="32" cy="45" rx="9.2" ry="13.6" fill="#65b8d5" stroke="#f3df9d" strokeWidth="1.2" />
              <circle cx="37" cy="36" r="2.4" fill="#ffd52f" stroke="#b78719" strokeWidth=".7" />
              <path d="m23 43 6-5 4 3 4-2 4 5-7 4-5-2-6 2-4-2 4-3Z" fill="#f4f0df" stroke="#667982" strokeWidth=".8" />
              <path d="M23 47h18l-2 5H25l-2-5Z" fill="#557d48" />
              <path d="m31 51-4 5 6-2 5 3-3-6 3-3-6 2-5-2 4 3Z" fill="#278db6" />
              <path d="M26 62h12l-2 4h-8l-2-4Z" fill="#9d6b2f" stroke="#6d4e2e" strokeWidth="1" />
              <path d="M32 65v10m-4-8h8" stroke="#a87a37" strokeWidth="2" />
            </svg>
          </span>
          <div className="persona-id__issuer">
            <strong>ECUADOR</strong>
            <span>IDENTIFICACIÓN DE PERSONA</span>
          </div>
          <span className="persona-id__tag">FICHA CONSULTADA</span>
        </header>

        <div className="persona-id__body">
          <div className="persona-id__portrait" aria-busy={imageLoading}>
            {imageURL && failedImageURL !== imageURL ? (
              <img
                src={imageURL}
                alt={`Fotografía de ${fullName}`}
                draggable={false}
                onError={() => setFailedImageURL(imageURL)}
              />
            ) : imageLoading ? (
              <span className="spinner" role="status" aria-label="Cargando foto" />
            ) : photoFailed ? (
              <div className="persona-id__photo-fallback is-error" role="group" aria-label="La foto no pudo cargarse">
                <svg viewBox="0 0 80 96" fill="none" aria-hidden="true">
                  <circle cx="40" cy="29" r="16" />
                  <path d="M10 88c2-21 13-34 30-34s28 13 30 34" />
                </svg>
                <strong aria-hidden="true">{initials(fullName)}</strong>
                <small role="status">Error al cargar la foto</small>
                {onRetryPhoto && <button type="button" className="persona-id__photo-retry" onClick={onRetryPhoto}>Reintentar</button>}
              </div>
            ) : (
              <div className="persona-id__photo-fallback" role="img" aria-label="No hay una fotografía disponible">
                <svg viewBox="0 0 80 96" fill="none" aria-hidden="true">
                  <circle cx="40" cy="29" r="16" />
                  <path d="M10 88c2-21 13-34 30-34s28 13 30 34" />
                </svg>
                <strong aria-hidden="true">{initials(fullName)}</strong>
                <small>Foto no disponible</small>
              </div>
            )}
          </div>

          <div className="persona-id__fields">
            <div className="persona-id__field persona-id__field--wide">
              <span>NOMBRES Y APELLIDOS</span>
              <strong id="drawer-title">{fullName}</strong>
            </div>
            <div className="persona-id__field">
              <span>NÚMERO DE CÉDULA</span>
              <strong className="persona-id__mono">{displayValue(persona.cedula)}</strong>
            </div>
            <div className="persona-id__field">
              <span>FECHA DE NACIMIENTO</span>
              <strong className="persona-id__mono">{birthDate}</strong>
            </div>
            <div className="persona-id__field">
              <span>SEXO</span>
              <strong>{displayValue(persona.sexo)}</strong>
            </div>
            <div className="persona-id__field">
              <span>NACIONALIDAD</span>
              <strong>{displayValue(persona.nacionalidad)}</strong>
            </div>
            <div className="persona-id__field persona-id__field--wide">
              <span>LUGAR DE NACIMIENTO</span>
              <strong>{birthplace}</strong>
            </div>
          </div>
        </div>

        <footer className="persona-id__footer">REPRESENTACIÓN VISUAL DE LOS DATOS DE ESTA FICHA · NO ES UN DOCUMENTO OFICIAL</footer>
      </section>
    </div>
  )
}
