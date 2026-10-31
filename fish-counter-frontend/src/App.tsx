import { lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Bubbles from './components/Bubbles'
import LoadingSpinner from './components/LoadingSpinner'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import { useAuth } from './context/AuthContext'
import { GameProvider } from './context/GameContext'
import Home from './pages/Home'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Register from './pages/Register'

// Gameplay and data screens are split into their own chunks and loaded on demand.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Difficulty = lazy(() => import('./pages/Difficulty'))
const Game = lazy(() => import('./pages/Game'))
const Leaderboard = lazy(() => import('./pages/Leaderboard'))
const Profile = lazy(() => import('./pages/Profile'))
const Recovery = lazy(() => import('./pages/Recovery'))
const Result = lazy(() => import('./pages/Result'))

// Timed screens get a calm background: nothing drifts across a ticking puzzle.
const CALM_ROUTES = ['/game', '/recovery']

export default function App() {
  const { user } = useAuth()
  const { pathname } = useLocation()

  return (
    <>
      <div className="ocean-backdrop" aria-hidden="true" />
      <Bubbles calm={CALM_ROUTES.includes(pathname)} />
      <Navbar />
      <main>
        {/* Keyed by player: a different (or no) user always starts with a clean game state. */}
        <GameProvider key={user?.id ?? 'guest'}>
          <Suspense fallback={<LoadingSpinner label="Loading…" />}>
          <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
  
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/difficulty" element={<Difficulty />} />
                <Route path="/game" element={<Game />} />
                <Route path="/recovery" element={<Recovery />} />
                <Route path="/result" element={<Result />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/profile" element={<Profile />} />
              </Route>
  
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </GameProvider>
      </main>
    </>
  )
}
