import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { fetchEstudiantesByIdentificacion, UnauthorizedError, type EstudianteInfo } from '../api'
import { Navbar } from '../components/Navbar'
import { EyeIcon } from '../components/icons'
import { ProfileIcon } from '../components/profileIcons'
import { StudentClassmates } from '../components/StudentClassmates'
import { useAuth } from '../context/useAuth'

type RecordResult =
  | { key: string; record: EstudianteInfo | null }
  | { key: string; error: string }

export function StudentRecordPage() {
  const { cedula = '', registro = '' } = useParams()
  const { pathname, search, hash, state } = useLocation()
  const { token, signOut } = useAuth()
  const [result, setResult] = useState<RecordResult | null>(null)
  const key = `${cedula}:${registro}`
  const recordIndex = /^[1-9]\d*$/.test(registro) ? Number(registro) - 1 : -1
  const current = result?.key === key ? result : null

  useEffect(() => {
    window.scrollTo(0, 0)
    if (!/^\d{9,10}$/.test(cedula) || !Number.isSafeInteger(recordIndex) || recordIndex < 0) {
      return
    }

    const controller = new AbortController()
    fetchEstudiantesByIdentificacion(cedula.padStart(10, '0'), token, controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) setResult({ key, record: records[recordIndex] ?? null })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof UnauthorizedError) {
          signOut()
          return
        }
        setResult({ key, error: 'No se pudo consultar el registro educativo.' })
      })
    return () => controller.abort()
  }, [cedula, key, recordIndex, signOut, token])

  const invalid = !/^\d{9,10}$/.test(cedula) || !Number.isSafeInteger(recordIndex) || recordIndex < 0
  const error = current && 'error' in current ? current.error : null
  const record = current && 'record' in current ? current.record : null

  return (
    <div className="app-background">
      <Navbar />
      <main className="app profile-page education-detail">
        <div className="profile-page-actions">
          <Link className="button button-ghost" to={`/persona/${encodeURIComponent(cedula)}`} state={state}>
            ← Volver a la ficha
          </Link>
        </div>
        <section className="panel profile-card education-detail__summary" aria-labelledby="student-record-title">
          <header className="education-detail__heading">
            <span className="profile-field-icon"><ProfileIcon name="instruccion" /></span>
            <div>
              {record && <span className="eyebrow">Registro educativo</span>}
              <h1 id="student-record-title">{record?.institucion?.trim() || 'Registro educativo'}</h1>
            </div>
          </header>
          {invalid || (current && !error && !record) ? (
            <p role="status">No se encontró el registro educativo.</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : record ? (
            <dl className="profile-fields education-detail__fields">
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="cedula" /></span>Identificación</dt>
                <dd className="mono">{record.identificacion?.trim() || '—'}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="expedicion" /></span>Año</dt>
                <dd>{record.anio?.trim() || '—'}</dd>
              </div>
              <div className="profile-field">
                <dt><span className="profile-field-icon"><ProfileIcon name="nombre" /></span>Paralelo</dt>
                <dd>{record.nombreParalelo?.trim() || '—'}</dd>
              </div>
            </dl>
          ) : (
            <p className="profile-family-status" role="status">
              <span className="spinner" aria-hidden="true" />
              Consultando registro educativo…
            </p>
          )}
          {record?.insestCodigo && (
            <Link
              className="button button-primary education-detail__action"
              to={`/unidades-educativas/${encodeURIComponent(record.insestCodigo)}`}
              state={{ studentRecordOrigin: { to: `${pathname}${search}${hash}`, state } }}
            >
              <EyeIcon /> Ver institución
            </Link>
          )}
        </section>
        {record?.curparCodigo && (
          <section className="panel profile-card education-detail__classmates" aria-labelledby="classmates-title">
            <header className="education-detail__heading">
              <span className="profile-field-icon"><ProfileIcon name="nombre" /></span>
              <h2 id="classmates-title">Compañeros del paralelo</h2>
            </header>
            <StudentClassmates
              key={JSON.stringify([key, token, record.curparCodigo])}
              codigo={record.curparCodigo}
              identificacion={record.identificacion}
              token={token}
              onUnauthorized={signOut}
            />
          </section>
        )}
      </main>
    </div>
  )
}
