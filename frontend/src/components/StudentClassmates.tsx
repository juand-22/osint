import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fetchEstudiantesByParalelo, normalizeName, UnauthorizedError, type EstudianteParalelo } from '../api'
import { useLazyPersonaImage } from '../hooks/useLazyPersonaImage'
import { Avatar } from './Avatar'
import { EyeIcon } from './icons'

export function ClassmateCard({ student, token, onUnauthorized, heading, autoLoadPhoto = false }: {
  student: EstudianteParalelo
  token: string | null
  onUnauthorized: () => void
  heading?: string
  autoLoadPhoto?: boolean
}) {
  const location = useLocation()
  const identification = student.identificacion
  const cedula = /^\d{9,10}$/.test(identification) ? identification.padStart(10, '0') : null
  const { canShow, error, imageURL, isLoading, showPhoto, unavailable } =
    useLazyPersonaImage(cedula, token, 'classmate', onUnauthorized)
  const name = student.nombres || 'Nombre no disponible'

  useEffect(() => {
    if (autoLoadPhoto && canShow && !imageURL && !error) {
      void showPhoto()
    }
  }, [autoLoadPhoto, canShow, error, imageURL, showPhoto])

  return (
    <article className="profile-parent classmate-card">
      {heading && (
        <>
          <h3 className="classmate-card__heading">{heading}</h3>
          <hr className="classmate-card__divider" />
        </>
      )}
      <Avatar
        name={name}
        imageURL={imageURL ?? undefined}
        onShowPhoto={canShow ? showPhoto : undefined}
        loading={isLoading}
        photoError={error}
        unavailable={unavailable}
        size="xl"
      />
      {heading ? <h4>{name}</h4> : <h3>{name}</h3>}
      <span className="profile-parent-cedula mono">{identification}</span>
      {cedula ? (
        <Link
          className="button button-primary"
          to={`/persona/${encodeURIComponent(cedula)}`}
          state={{
            previousProfile: `${location.pathname}${location.search}${location.hash}`,
            previousProfileKind: 'student-record',
            previousState: location.state,
          }}
        >
          <EyeIcon /> Ver ficha
        </Link>
      ) : (
        <button type="button" className="button button-primary" disabled>
          <EyeIcon /> Ver ficha
        </button>
      )}
    </article>
  )
}

export function StudentClassmates({ codigo, identificacion, token, onUnauthorized }: {
  codigo: string
  identificacion: string
  token: string | null
  onUnauthorized: () => void
}) {
  const [result, setResult] = useState<{ students: EstudianteParalelo[] } | { error: string } | null>(null)
  const [nombre, setNombre] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchEstudiantesByParalelo(codigo, token, controller.signal)
      .then((students) => {
        if (!controller.signal.aborted) setResult({ students })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof UnauthorizedError) {
          onUnauthorized()
          return
        }
        setResult({ error: error instanceof Error ? error.message : 'No se pudo consultar la lista de compañeros.' })
      })
    return () => controller.abort()
  }, [codigo, onUnauthorized, token])

  if (!result) return <p role="status">Consultando compañeros…</p>
  if ('error' in result) return <p role="alert">{result.error}</p>

  const currentID = identificacion.padStart(10, '0')
  const student = result.students.find((entry) => entry.identificacion.padStart(10, '0') === currentID)
  const classmates = result.students.filter((entry) => entry.identificacion.padStart(10, '0') !== currentID)
  const terms = normalizeName(nombre).split(/\s+/).filter(Boolean)
  const filteredClassmates = terms.length
    ? classmates.filter((classmate) => {
        const name = normalizeName(classmate.nombres)
        return terms.every((term) => name.includes(term))
      })
    : classmates

  return (
    <div className="profile-family-results">
      {student && (
        <div className="profile-relative-grid classmate-featured">
          <ClassmateCard
            student={student}
            token={token}
            onUnauthorized={onUnauthorized}
            heading="Estudiante del registro"
            autoLoadPhoto
          />
        </div>
      )}
      {student && classmates.length > 0 && <hr className="classmate-card__divider" />}
      {classmates.length > 0 && (
        <div className={`field${terms.length ? ' field-active' : ''}`}>
          <label htmlFor="classmate-name">Buscar compañero por nombre</label>
          <input
            id="classmate-name"
            type="search"
            autoComplete="off"
            placeholder="Nombre o apellido"
            value={nombre}
            onChange={(event) => setNombre(event.target.value)}
          />
        </div>
      )}
      {terms.length > 0 && filteredClassmates.length > 0 && (
        <p className="results-count" role="status">
          Mostrando {filteredClassmates.length} de {classmates.length} compañeros
        </p>
      )}
      {filteredClassmates.length ? (
        <div className="profile-relative-grid">
          {filteredClassmates.map((classmate) => (
            <ClassmateCard
              key={JSON.stringify([classmate.identificacion, classmate.nombres])}
              student={classmate}
              token={token}
              onUnauthorized={onUnauthorized}
            />
          ))}
        </div>
      ) : (
        <p role="status">
          {terms.length ? 'No se encontraron compañeros con ese nombre.' : 'No se encontraron compañeros en este paralelo.'}
        </p>
      )}
    </div>
  )
}
