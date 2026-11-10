import { LockOpen, Play } from 'lucide-react'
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
import { DIFFICULTY_THEME } from '../theme/difficulty'
import { DIFFICULTIES, type Difficulty as DifficultyName } from '../types'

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
          const theme = DIFFICULTY_THEME[difficulty]
          const Icon = theme.icon
          const unlocked = unlockedFor(difficulty)
          const progress = profile.data?.progress.find((p) => p.difficulty === difficulty)
          const selectedLevel = chosenLevels[difficulty]
          const busy = pending !== null

          return (
            <li
              key={difficulty}
              className={`card group flex flex-col overflow-hidden !p-0 transition hover:-translate-y-1 ${theme.ring}`}
            >
              {/* Scene header: the picture's dark left side carries the title. */}
              <div className="relative isolate aspect-[2/1] max-h-56 w-full overflow-hidden">
                <img
                  src={theme.image}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="absolute inset-0 -z-10 size-full object-cover object-right transition duration-700 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 bg-linear-to-t from-deep via-transparent to-transparent"
                />
                <div className="flex h-full flex-col justify-between p-5 sm:p-6">
                  <span className={`badge self-start backdrop-blur-sm ${theme.badge}`}>
                    <Icon aria-hidden="true" className="size-3.5" />
                    {difficulty}
                  </span>
                  <div>
                    <h2 className="text-3xl drop-shadow-[0_2px_6px_rgb(0_0_0_/_0.6)]">{theme.title}</h2>
                    <p className={`font-display text-lg font-semibold ${theme.accent}`}>{theme.tagline}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col px-5 pb-5 sm:px-6 sm:pb-6">
                <p className="mt-1 text-mist">{theme.description}</p>

                <div className="mt-4 min-h-12 text-sm text-mist">
                  {profile.loading ? (
                    <LoadingSpinner inline label="Loading progress…" />
                  ) : progress ? (
                    <p>
                      Highest level completed: <strong className="text-foam">{progress.highestLevel}</strong> · Total
                      score: <strong className="text-gold">{formatPoints(progress.totalScore)}</strong>
                    </p>
                  ) : profile.data ? (
                    <p className="flex items-center gap-1.5">
                      <LockOpen aria-hidden="true" className="size-3.5" />
                      Not started yet - Level 1 is unlocked.
                    </p>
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
                    {pending === difficulty ? (
                      <LoadingSpinner inline label="Starting…" />
                    ) : (
                      <>
                        <Play aria-hidden="true" className="size-5 fill-current" />
                        Play
                      </>
                    )}
                  </button>
                </div>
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
