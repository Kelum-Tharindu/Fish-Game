import { Anchor, Fish, Flame, Skull, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toApiError } from '../api/axios'
import { getProfile } from '../api/playerApi'
import { useApiQuery } from '../api/useApiQuery'
import ConfirmDialog from '../components/ConfirmDialog'
import ErrorNotice from '../components/ErrorNotice'
import LoadingSpinner from '../components/LoadingSpinner'
import { useGame } from '../context/GameContext'
import { formatPoints } from '../format'
import { DIFFICULTIES, type Difficulty as DifficultyName } from '../types'

interface Theme {
  title: string
  tagline: string
  description: string
  icon: LucideIcon
  card: string
  accent: string
}

// Presentation only. Which levels are playable is decided by the backend.
const THEMES: Record<DifficultyName, Theme> = {
  EASY: {
    title: 'Shallow Reef',
    tagline: 'Count the fish',
    description: 'Calm, bright water. How many fish are swimming around?',
    icon: Fish,
    card: 'from-turquoise/25 to-ocean/10',
    accent: 'text-turquoise',
  },
  MEDIUM: {
    title: 'Sunken Cove',
    tagline: 'Fish plus chests',
    description: 'Treasure chests join the scene. Add the fish and the chests together.',
    icon: Anchor,
    card: 'from-gold/25 to-ocean/10',
    accent: 'text-gold',
  },
  HARD: {
    title: 'Dark Trench',
    tagline: 'The difference',
    description: 'Visibility drops. Work out the difference between fish and chests.',
    icon: Flame,
    card: 'from-coral/25 to-ocean/10',
    accent: 'text-coral',
  },
  HARDEST: {
    title: 'Abyss',
    tagline: 'The product',
    description: 'Only for the bold. Multiply the fish by the chests - and be quick.',
    icon: Skull,
    card: 'from-fuchsia-400/25 to-ocean/10',
    accent: 'text-fuchsia-300',
  },
}

interface Conflict {
  difficulty: DifficultyName
  level?: number
}

export default function Difficulty() {
  const { startGame, resumeGame, abandonGame } = useGame()
  const navigate = useNavigate()
  const profile = useApiQuery('profile', getProfile)

  const [chosenLevels, setChosenLevels] = useState<Partial<Record<DifficultyName, number>>>({})
  const [pending, setPending] = useState<DifficultyName | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [resolving, setResolving] = useState(false)
  const [conflictError, setConflictError] = useState<string | null>(null)

  const unlockedFor = (difficulty: DifficultyName): number | null => {
    if (!profile.data) return null
    const progress = profile.data.progress.find((p) => p.difficulty === difficulty)
    return (progress?.highestLevel ?? 0) + 1 // the backend unlocks the next level after the highest completed
  }

  async function play(difficulty: DifficultyName, level?: number) {
    setPending(difficulty)
    setError(null)
    try {
      await startGame(difficulty, level)
      navigate('/game')
    } catch (failure) {
      const apiError = toApiError(failure)
      if (apiError.status === 409 && /active game/i.test(apiError.serverMessage ?? '')) {
        // Never silently replace a running game: let the player decide.
        setConflict({ difficulty, level })
      } else {
        setError(apiError.message)
      }
    } finally {
      setPending(null)
    }
  }

  async function resumeExisting() {
    setResolving(true)
    setConflictError(null)
    try {
      await resumeGame({ quiet: true })
      navigate('/game')
    } catch (failure) {
      setConflictError(toApiError(failure).message)
    } finally {
      setResolving(false)
    }
  }

  async function abandonAndStart() {
    if (!conflict) return
    setResolving(true)
    setConflictError(null)
    try {
      await abandonGame()
      await startGame(conflict.difficulty, conflict.level)
      setConflict(null)
      navigate('/game')
    } catch (failure) {
      setConflictError(toApiError(failure).message)
    } finally {
      setResolving(false)
    }
  }

  return (
    <div className="page">
      <h1 className="text-3xl sm:text-4xl">Choose your depth</h1>
      <p className="mt-2 max-w-2xl text-lg text-mist">
        Each difficulty keeps its own progress. You always start at your highest unlocked level unless you
        pick an earlier one.
      </p>

      {error && (
        <div className="mt-6">
          <ErrorNotice title="Could not start the game" message={error} />
        </div>
      )}
      {profile.error && (
        <div className="mt-6">
          <ErrorNotice
            title="Could not load your progress"
            message={`${profile.error.message} You can still play from your highest unlocked level.`}
            onRetry={profile.reload}
          />
        </div>
      )}

      <ul className="mt-8 grid gap-6 sm:grid-cols-2">
        {DIFFICULTIES.map((difficulty) => {
          const theme = THEMES[difficulty]
          const Icon = theme.icon
          const unlocked = unlockedFor(difficulty)
          const progress = profile.data?.progress.find((p) => p.difficulty === difficulty)
          const selectedLevel = chosenLevels[difficulty]
          const busy = pending !== null

          return (
            <li key={difficulty} className={`card flex flex-col bg-gradient-to-br ${theme.card}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`text-sm font-extrabold tracking-wider uppercase ${theme.accent}`}>{difficulty}</p>
                  <h2 className="mt-1 text-2xl">{theme.title}</h2>
                  <p className="font-semibold text-foam">{theme.tagline}</p>
                </div>
                <Icon aria-hidden="true" className={`size-10 shrink-0 ${theme.accent}`} />
              </div>
              <p className="mt-3 text-mist">{theme.description}</p>

              <div className="mt-4 min-h-12 text-sm text-mist">
                {profile.loading ? (
                  <LoadingSpinner inline label="Loading progress…" />
                ) : progress ? (
                  <p>
                    Highest level completed: <strong className="text-foam">{progress.highestLevel}</strong> · Total
                    score: <strong className="text-gold">{formatPoints(progress.totalScore)}</strong>
                  </p>
                ) : profile.data ? (
                  <p>Not started yet - Level 1 is unlocked.</p>
                ) : null}
              </div>

              {unlocked !== null && unlocked > 1 && (
                <div className="mt-2">
                  <label htmlFor={`level-${difficulty}`} className="field-label">
                    Start at level
                  </label>
                  <select
                    id={`level-${difficulty}`}
                    className="field-input"
                    value={selectedLevel ?? unlocked}
                    disabled={busy}
                    onChange={(event) =>
                      setChosenLevels((levels) => ({ ...levels, [difficulty]: Number(event.target.value) }))
                    }
                  >
                    {Array.from({ length: unlocked }, (_, i) => unlocked - i).map((level) => (
                      <option key={level} value={level}>
                        Level {level}
                        {level === unlocked ? ' (highest unlocked)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-auto pt-5">
                <button
                  type="button"
                  className="btn btn-primary btn-lg w-full"
                  disabled={busy}
                  aria-label={`Play ${difficulty}`}
                  onClick={() => play(difficulty, selectedLevel)}
                >
                  {pending === difficulty ? <LoadingSpinner inline label="Starting…" /> : 'Play'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <ConfirmDialog
        open={conflict !== null}
        title="You already have a game in progress"
        description="Only one game can be active at a time. Pick up where you left off, or abandon it to start this one."
        confirmLabel="Abandon & start new"
        cancelLabel="Cancel"
        tone="danger"
        busy={resolving}
        error={conflictError}
        onConfirm={abandonAndStart}
        onCancel={() => {
          setConflict(null)
          setConflictError(null)
        }}
      >
        <button type="button" className="btn btn-gold" onClick={resumeExisting} disabled={resolving}>
          Resume game
        </button>
      </ConfirmDialog>
    </div>
  )
}
