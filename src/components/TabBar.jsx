import { NavLink } from 'react-router-dom'
import './TabBar.css'

// Bottom navigation between the two browse screens.
export default function TabBar() {
  return (
    <nav className="tab-bar" aria-label="Main">
      <NavLink to="/" end className="tab-bar__tab">
        <span className="tab-bar__icon">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M4 4h4.5v4.5H4zM9.75 4h4.5v4.5h-4.5zM15.5 4H20v4.5h-4.5zM4 9.75h4.5v4.5H4zM9.75 9.75h4.5v4.5h-4.5zM15.5 9.75H20v4.5h-4.5zM4 15.5h4.5V20H4zM9.75 15.5h4.5V20h-4.5zM15.5 15.5H20V20h-4.5z"
              fill="currentColor"
            />
          </svg>
        </span>
        <span className="tab-bar__label">Inspire</span>
      </NavLink>
      <NavLink to="/recipes" className="tab-bar__tab">
        <span className="tab-bar__icon">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </span>
        <span className="tab-bar__label">Recipes</span>
      </NavLink>
    </nav>
  )
}
