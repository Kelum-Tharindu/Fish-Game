import { LogOut, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'

const PLAYER_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/difficulty', label: 'Play' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/profile', label: 'Profile' },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-xl px-3 py-2 font-display text-base font-semibold tracking-wide transition ${
    isActive
      ? 'bg-turquoise/15 text-turquoise shadow-[inset_0_-2px_0_var(--color-turquoise)]'
      : 'text-mist hover:bg-white/5 hover:text-foam'
  }`

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const closeMenu = () => setMenuOpen(false)

  async function handleLogout() {
    setSigningOut(true)
    await logout() // clears tokens + user; the login page shows the outcome notice
    setSigningOut(false)
    setMenuOpen(false)
    navigate('/login', { replace: true })
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-abyss/75 backdrop-blur-md">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6"
      >
        <Link to="/" onClick={closeMenu} className="group flex items-center gap-3 rounded-xl">
          <img
            src="/images/logo.png"
            alt=""
            className="size-11 drop-shadow-[0_4px_10px_rgb(47_139_255_/_0.45)] transition group-hover:rotate-[-8deg]"
            width={44}
            height={44}
          />
          <span className="font-display text-2xl font-semibold tracking-tight">
            Fish <span className="text-gold">Counter</span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden items-center gap-1 md:flex">
          {user &&
            PLAYER_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-xl px-1 py-1 text-sm font-semibold text-mist transition hover:bg-white/5"
              >
                <Avatar src={user.avatar} name={user.displayName} className="size-9 text-base" />
                <span>
                  Signed in as <strong className="text-foam">{user.displayName}</strong>
                </span>
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleLogout}
                disabled={signingOut}
              >
                <LogOut aria-hidden="true" className="size-4" />
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary">
                Register
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="btn btn-secondary size-11 px-0 md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </nav>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-white/10 px-4 pb-4 md:hidden">
          <div className="mt-3 flex flex-col gap-1">
            {user ? (
              <>
                <p className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-mist">
                  <Avatar src={user.avatar} name={user.displayName} className="size-8 text-sm" />
                  <span>
                    Signed in as <strong className="text-foam">{user.displayName}</strong>
                  </span>
                </p>
                {PLAYER_LINKS.map((link) => (
                  <NavLink key={link.to} to={link.to} className={linkClass} onClick={closeMenu}>
                    {link.label}
                  </NavLink>
                ))}
                <button
                  type="button"
                  className="btn btn-secondary mt-2"
                  onClick={handleLogout}
                  disabled={signingOut}
                >
                  <LogOut aria-hidden="true" className="size-4" />
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary" onClick={closeMenu}>
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary" onClick={closeMenu}>
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
