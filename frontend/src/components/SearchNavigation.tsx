import { NavLink } from 'react-router-dom'
import { SearchIcon } from './icons'
import { ProfileIcon } from './profileIcons'

export function SearchNavigation() {
  return (
    <nav className="search-navigation" aria-label="Buscadores">
      <NavLink end to="/" className="search-navigation__link"><SearchIcon /> Personas</NavLink>
      <NavLink to="/unidades-educativas" className="search-navigation__link">
        <ProfileIcon name="instruccion" /> Unidades educativas
      </NavLink>
    </nav>
  )
}
