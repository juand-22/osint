import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export function Navbar() {
  const { token, profileName, profileUsername } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const showBack = location.pathname !== '/'
  const firstWord = (profileName?.trim() || profileUsername || 'Perfil').split(
    /\s+/,
  )[0]
  const initial = Array.from(firstWord)[0]?.toLocaleUpperCase() ?? 'P'

  return (
    <header className="navbar">
      <div className="navbar__inner">
        {showBack && (
          <button
            className="navbar-back"
            type="button"
            aria-label="Volver a la página anterior"
            title="Volver"
            onClick={() => {
              const historyIndex = window.history.state?.idx
              if (typeof historyIndex === 'number' && historyIndex > 0) {
                navigate(-1)
              } else {
                navigate('/')
              }
            }}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M15.5 10H4.5m0 0 5-5m-5 5 5 5" />
            </svg>
          </button>
        )}
        <Link
          className="navbar__brand"
          to="/"
          aria-label="OSINT Ecuador, volver al buscador"
        >
          <span className="navbar__logo" aria-hidden="true">
            OS
          </span>
          <div className="navbar__identity">
            <span className="navbar__name">OSINT <span className="navbar__country">Ecuador</span></span>
            <span className="navbar__sub">Consulta de personas</span>
          </div>
        </Link>

        {token && (
          <div className="navbar__actions">
            <Link
              className="navbar-profile"
              to="/profile"
              aria-label={`Abrir perfil de ${firstWord}`}
            >
              <span className="navbar-profile__avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="navbar-profile__details">
                <span className="navbar-profile__eyebrow">Mi perfil</span>
                <span className="navbar-profile__name">{firstWord}</span>
              </span>
              <svg className="navbar-profile__chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="m7 4 6 6-6 6" />
              </svg>
            </Link>
          </div>
        )}
      </div>
    </header>
  )
}
