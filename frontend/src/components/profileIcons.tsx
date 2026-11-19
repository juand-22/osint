import type { ReactNode } from 'react'

export type ProfileIconName =
  | 'cedula'
  | 'ruc'
  | 'denuncias'
  | 'nombre'
  | 'grupo'
  | 'nacimiento'
  | 'dactilar'
  | 'expedicion'
  | 'sexo'
  | 'estado-civil'
  | 'lugar'
  | 'domicilio'
  | 'profesion'
  | 'nacionalidad'
  | 'instruccion'
  | 'condicion'
  | 'servicio'

const icons: Record<ProfileIconName, ReactNode> = {
  cedula: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.2" />
      <circle cx="8.5" cy="11" r="1.7" />
      <path d="M5.9 15.3c.5-1.4 1.5-2.1 2.6-2.1s2.1.7 2.6 2.1" />
      <path d="M14 10h4M14 13h3" />
    </>
  ),
  ruc: (
    <>
      <path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" />
      <path d="M9 8h6M9 11.5h6M9 15h3.5" />
    </>
  ),
  denuncias: (
    <>
      <path d="M12 3.2 19 6v5.1c0 4.2-2.8 7.6-7 9.7-4.2-2.1-7-5.5-7-9.7V6z" />
      <path d="M12 8v4.2M12 15.8h.01" />
    </>
  ),
  nombre: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.2 19.5c.7-3.2 3.4-5 6.8-5s6.1 1.8 6.8 5" />
    </>
  ),
  grupo: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 19v-1.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V19M16 5.2a3 3 0 0 1 0 5.6M17.5 13.6a4 4 0 0 1 3.5 4V19" />
    </>
  ),
  nacimiento: (
    <>
      <path d="M4 20h16" />
      <path d="M5.5 20v-6.4A2.6 2.6 0 0 1 8.1 11h7.8a2.6 2.6 0 0 1 2.6 2.6V20" />
      <path d="M5.5 15.4c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0" />
      <path d="M8.5 11V8.3M12 11V7.6M15.5 11V8.3" />
      <path d="M8.5 8.3c-.5-.5-.5-1.3 0-1.8l.4-.4.4.4c.5.5.5 1.3 0 1.8M12 7.6c-.5-.5-.5-1.3 0-1.8l.4-.4.4.4c.5.5.5 1.3 0 1.8M15.5 8.3c-.5-.5-.5-1.3 0-1.8l.4-.4.4.4c.5.5.5 1.3 0 1.8" />
    </>
  ),
  dactilar: (
    <>
      <path d="M12 11.5a3.5 3.5 0 0 1 3.5 3.5c0 1.6-.3 3.1-.9 4.5" />
      <path d="M8.5 15a3.5 3.5 0 0 1 3.5-3.5" />
      <path d="M6.2 13.2A6.5 6.5 0 0 1 18 14.5c0 1.5-.2 3-.6 4.4" />
      <path d="M4.8 10.5A8.2 8.2 0 0 1 12 5.5c2.9 0 5.5 1.5 7 3.8" />
      <path d="M7.2 18.3c.8-1.5 1.3-3.2 1.3-5" />
      <path d="M12 15.5c0 1.5-.3 2.9-.8 4.2" />
    </>
  ),
  expedicion: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2.2" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
      <path d="M8 14h2M14 14h2M8 17h2M14 17h2" />
    </>
  ),
  sexo: (
    <>
      <circle cx="9.5" cy="14.5" r="3.8" />
      <path d="M9.5 10.7V4.5M7.2 6.8h4.6" />
      <path d="m12.3 11.7 5.2-5.2M14.8 6.5H18v3.2" />
    </>
  ),
  'estado-civil': (
    <path d="M12 20s-7-4.4-7-9.2A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7 2.8C19 15.6 12 20 12 20Z" />
  ),
  lugar: (
    <>
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </>
  ),
  domicilio: (
    <>
      <path d="m4 10.5 8-6.5 8 6.5" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </>
  ),
  profesion: (
    <>
      <rect x="3.5" y="7" width="17" height="12" rx="2.2" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M3.5 11.5h17M10 11.5V13h4v-1.5" />
    </>
  ),
  nacionalidad: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5c3.5-2 7 2 12 0v8c-5 2-8.5-2-12 0" />
    </>
  ),
  instruccion: (
    <>
      <path d="m3 9 9-4.5L21 9l-9 4.5L3 9Z" />
      <path d="M7 11.2V16c2.8 1.8 7.2 1.8 10 0v-4.8" />
      <path d="M21 9v5" />
    </>
  ),
  condicion: (
    <>
      <path d="M12 3.5 14.4 5l2.8-.2 1.1 2.6 2.4 1.5-.6 2.7.6 2.7-2.4 1.5-1.1 2.6-2.8-.2L12 20.5 9.6 19l-2.8.2-1.1-2.6-2.4-1.5.6-2.7-.6-2.7 2.4-1.5 1.1-2.6 2.8.2Z" />
      <path d="m9 12.2 2 2 4-4.2" />
    </>
  ),
  servicio: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12 2.4 2.4 4.6-4.8" />
    </>
  ),
}

export function ProfileIcon({ name }: { name: ProfileIconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {icons[name]}
    </svg>
  )
}
