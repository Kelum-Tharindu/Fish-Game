import { Medal, Play, RotateCcw, Trophy, User as UserIcon, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getProfile } from '../api/playerApi'
import { useApiQuery } from '../api/useApiQuery'
import AbandonDialog from '../components/AbandonDialog'
import ErrorNotice from '../components/ErrorNotice'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressCard from '../components/ProgressCard'
import SceneBanner from '../components/SceneBanner'
import { useAuth } from '../context/AuthContext'
import { useGame } from '../context/GameContext'
import { formatPoints } from '../format'
import { DIFFICULTIES, type DifficultyProgress, type GameState } from '../types'

export default function Dashboard() {
  const { user } = useAuth()
  const { resumeGame } = useGame()
  const navigate = useNavigate()
  const [abandonOpen, setAbandonOpen] = useState(false)

  const profile = useApiQuery('profile', getProfile)
  // Asks the server whether a game is in progress (404 -> null). Note that
  // /game/resume also applies a round timeout that has already expired.
  const activeGame = useApiQuery<GameState | null>('active-game', () => resumeGame({ quiet: true }))

  const progressFor = (difficulty: DifficultyProgress['difficulty']) =>
    profile.data?.progress.find((p) => p.difficulty === difficulty)

  return (
    <div className="page">
      <SceneBanner image="/images/dashboard-banner.jpg">
        <p className="eyebrow text-turquoise">Captain's log</p>
        <h1 className="mt-2 text-4xl sm:text-5xl">
          Welcome back, <span className="text-gold">{user?.displayName ?? user?.username}</span>!
        </h1>
        <p className="mt-2 max-w-md text-lg text-mist">Ready for another dive?</p>
      </SceneBanner>

      {/* Play / resume */}
      <section aria-label="Game" className="mt-8 grid gap-5 lg:grid-cols-2">
        {activeGame.loading ? (
          <div className="card">
            <LoadingSpinner label="Checking for a game in progress…" />
          </div>
        ) : activeGame.error ? (
          <ErrorNotice
            title="Could not check for a game in progress"
            message={activeGame.error.message}
            onRetry={activeGame.reload}
          />
        ) : activeGame.data ? (
          <div className="card card-glow border-gold/30">
            <p className="badge bg-gold/20 text-gold">Game in progress</p>
            <h2 className="mt-3 text-2xl">
              {activeGame.data.difficulty} · Level {activeGame.data.currentLevel}
            </h2>
            <p className="mt-1 text-mist">
              Round {activeGame.data.currentRound} of {activeGame.data.totalRounds} ·{' '}
              {activeGame.data.remainingLives} {activeGame.data.remainingLives === 1 ? 'life' : 'lives'} left ·{' '}
              {formatPoints(activeGame.data.currentScore)} pts
            </p>
            {activeGame.data.recoveryRequired && (
              <p className="mt-2 font-semibold text-coral">You are out of lives - a recovery puzzle is waiting.</p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className="btn btn-gold btn-lg btn-shine" onClick={() => navigate('/game')}>
                <RotateCcw aria-hidden="true" className="size-5" />
                Resume Game
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setAbandonOpen(true)}>
                <XCircle aria-hidden="true" className="size-5" />
                Abandon
              </button>
            </div>
          </div>
        ) : null}

        <div
          className={`card relative isolate overflow-hidden sm:py-10 ${
            activeGame.data || activeGame.loading || activeGame.error ? '' : 'lg:col-span-2'
          }`}
        >
          <img
            src="/images/diff-easy.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 -z-10 size-full object-cover object-right opacity-60"
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-deep via-deep/80 to-transparent" />
          <h2 className="text-2xl">Start a new dive</h2>
          <p className="mt-1 max-w-xs text-mist">Pick a difficulty and see how deep you can go.</p>
          <Link to="/difficulty" className="btn btn-primary btn-lg mt-5">
            <Play aria-hidden="true" className="size-5" />
            Play Game
          </Link>
        </div>
      </section>

      {/* Progress */}
      <section aria-labelledby="progress-heading" className="mt-12">
        <h2 id="progress-heading" className="text-2xl">
          Your progress
        </h2>
        {profile.loading ? (
          <LoadingSpinner label="Loading your progress…" />
        ) : profile.error ? (
          <div className="mt-4">
            <ErrorNotice message={profile.error.message} onRetry={profile.reload} />
          </div>
        ) : (
          <>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {DIFFICULTIES.map((difficulty) => (
                <ProgressCard key={difficulty} difficulty={difficulty} progress={progressFor(difficulty)} />
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-label="Shortcuts" className="mt-10 flex flex-wrap gap-4">
        <Link to="/leaderboard" className="btn btn-secondary">
          <Trophy aria-hidden="true" className="size-5 text-gold" />
          Leaderboard
        </Link>
        <Link to="/profile" className="btn btn-secondary">
          <UserIcon aria-hidden="true" className="size-5 text-turquoise" />
          My profile
        </Link>
        <Link to="/difficulty" className="btn btn-secondary">
          <Medal aria-hidden="true" className="size-5 text-coral" />
          Choose difficulty
        </Link>
      </section>

      <AbandonDialog
        open={abandonOpen}
        onClose={() => setAbandonOpen(false)}
        onAbandoned={() => {
          setAbandonOpen(false)
          activeGame.reload()
          profile.reload()
        }}
      />
    </div>
  )
}
