import { Link, useNavigate } from 'react-router-dom'
import { Navbar } from '../components/Navbar'
import { LockIcon, LogoutIcon, UserIcon } from '../components/icons'
import { useAuth } from '../context/useAuth'

export function ProfilePage() {
  const { profileName, profileUsername, signOut } = useAuth()
  const navigate = useNavigate()
  const displayName = profileName?.trim() || 'Usuario'
  const initial = Array.from(displayName)[0]?.toLocaleUpperCase() ?? 'U'
  const username = profileUsername || 'Sin usuario'

  function handleSignOut() {
    signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="app-background">
      <Navbar />
      <main className="app account-page">
        <section className="panel account-container">
          <div className="account-container__top">
            <Link className="button account-back" to="/">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M15.5 10H4.5m0 0 5-5m-5 5 5 5" />
              </svg>
              <span>Volver al buscador</span>
            </Link>
            <span className="account-status">
              <span className="account-status__dot" />
              Cuenta activa
            </span>
          </div>

          <header className="account-page-heading">
            <p className="account-eyebrow">Mi espacio</p>
            <h1>Perfil de usuario</h1>
            <p>Consulta la información de tu cuenta y su seguridad.</p>
          </header>

          <div className="account-grid">
            <section className="account-card account-identity">
              <div className="account-identity__header">
                <span className="account-avatar" aria-hidden="true">
                  {initial}
                </span>
                <div className="account-identity__text">
                  <span className="account-eyebrow">Perfil personal</span>
                  <h2>{displayName}</h2>
                  <p>@{username}</p>
                </div>
              </div>

              <div className="account-detail">
                <span className="account-detail__icon">
                  <UserIcon />
                </span>
                <div>
                  <span className="account-detail__label">Nombre</span>
                  <strong>{displayName}</strong>
                </div>
              </div>

              <div className="account-detail">
                <span className="account-detail__icon">
                  <UserIcon />
                </span>
                <div>
                  <span className="account-detail__label">Usuario</span>
                  <strong>@{username}</strong>
                </div>
              </div>
            </section>

            <section className="account-card account-security">
              <div className="account-card__heading">
                <div>
                  <span className="account-eyebrow">Seguridad</span>
                  <h2>Cambiar contraseña</h2>
                </div>
              </div>

              <label className="account-password-field">
                Contraseña actual
                <input type="password" placeholder="••••••••" disabled />
              </label>
              <label className="account-password-field">
                Nueva contraseña
                <input type="password" placeholder="••••••••" disabled />
              </label>
              <button
                className="button button-primary account-password-submit"
                type="button"
                disabled
              >
                <LockIcon />
                Cambiar contraseña
              </button>
            </section>
          </div>

          <footer className="account-signout">
            <div>
              <h2>¿Terminaste por ahora?</h2>
              <p>Cierra tu sesión para proteger tu cuenta.</p>
            </div>
            <button
              className="button button-ghost account-signout__button"
              type="button"
              onClick={handleSignOut}
            >
              <LogoutIcon />

              Cerrar sesión
            </button>
          </footer>
        </section>
      </main>
    </div>
  )
}
