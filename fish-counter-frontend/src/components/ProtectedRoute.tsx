import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../context/AuthContext'

/**
 * Layout route that only renders its children for a signed-in player;
 * everyone else is sent to /login and returned here afterwards.
 *
 * This is a usability guard, not security: the backend enforces authentication
 * and authorisation on every protected endpoint regardless of the UI.
 */
export default function ProtectedRoute() {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}
