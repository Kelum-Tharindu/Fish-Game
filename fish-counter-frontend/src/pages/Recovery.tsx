import { ArrowRight, CheckCircle2, HeartPulse, LayoutDashboard, RefreshCcw, XCircle } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import AbandonDialog from '../components/AbandonDialog'
import AnswerForm from '../components/AnswerForm'
import ErrorNotice from '../components/ErrorNotice'
import FishPuzzle from '../components/FishPuzzle'
import GameHud from '../components/GameHud'
import GameTimer from '../components/GameTimer'
import LoadingSpinner from '../components/LoadingSpinner'
import { useGame } from '../context/GameContext'

/**
 * Shown when every life is gone. The player can win one life back with a
 * bonus puzzle (GET /recovery/puzzle + POST /recovery/answer) or restart the
 * level. Each puzzle token is single-use, so a wrong answer always leads to a
 * brand-new puzzle.
 */
export default function Recovery() {
  const {
    state,
    resumeGame,
    loadRecoveryPuzzle,
    submitRecoveryAnswer,
    expireRecoveryPuzzle,
    completeRecovery,
    restartLevel,
    retry,
  } = useGame()
  const navigate = useNavigate()
  const [abandonOpen, setAbandonOpen] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [noActiveGame, setNoActiveGame] = useState(false)
  // Set when the player abandons: skip the "restore game" request the idle state would trigger.
  const [leaving, setLeaving] = useState(false)

  const { phase, game, recovery, feedback, error, lifeLossCount } = state

  useEffect(() => {
    if (phase === 'idle') {
      if (leaving) return
      void resumeGame().then((resumed) => {
        if (!resumed) setNoActiveGame(true)
      })
    } else if (phase === 'recovery' && recovery.status === 'idle') {
      void loadRecoveryPuzzle()
    }
  }, [phase, leaving, recovery.status, resumeGame, loadRecoveryPuzzle])

  if (phase === 'idle') {
    return noActiveGame ? <Navigate to="/dashboard" replace /> : <div className="page"><LoadingSpinner label="Restoring your game…" /></div>
  }
  if (phase === 'error') {
    return (
      <div className="page mx-auto max-w-2xl">
        <ErrorNotice message={error ?? 'Something went wrong.'} onRetry={() => void retry()}>
          <Link to="/dashboard" className="btn btn-secondary">
            Back to dashboard
          </Link>
        </ErrorNotice>
      </div>
    )
  }
  // Recovery is no longer required (it was won, or the level restarted): back to the game.
  if (phase !== 'recovery') return <Navigate to="/game" replace />

  const { puzzle, status, lastResult } = recovery

  async function handleRestart() {
    setRestarting(true)
    await restartLevel()
    setRestarting(false)
  }

  return (
    <div className="page max-w-4xl">
      {game && (
        <GameHud
          game={game}
          lossCount={lifeLossCount}
          timer={
            puzzle && (status === 'ready' || status === 'submitting') ? (
              <GameTimer deadlineAt={puzzle.deadlineAt} onExpire={() => void expireRecoveryPuzzle()} />
            ) : (
              <GameTimer deadlineAt={null} />
            )
          }
        />
      )}

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        aria-label="Recovery"
        className="card mt-6 flex flex-col items-center gap-6 sm:p-8"
      >
        {status === 'solved' ? (
          <div role="status" className="flex w-full max-w-md flex-col items-center gap-3 py-4 text-center">
            <CheckCircle2 aria-hidden="true" className="size-16 text-turquoise" />
            <h1 className="text-3xl text-turquoise">You are back in the game!</h1>
            <p className="text-lg text-mist">
              Recovery worked - you have {game?.remainingLives ?? lastResult?.remainingLives}{' '}
              {(game?.remainingLives ?? lastResult?.remainingLives) === 1 ? 'life' : 'lives'} again.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-lg mt-3 w-full"
              autoFocus
              onClick={() => {
                completeRecovery() // RECOVERY_COMPLETED: the Game screen fetches the next puzzle
                navigate('/game')
              }}
            >
              Continue playing
              <ArrowRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        ) : (
          <>
            <div className="text-center">
              <HeartPulse aria-hidden="true" className="mx-auto size-12 text-coral" />
              <h1 className="mt-2 text-3xl">Out of lives - but not out of the game</h1>
              <p className="mt-2 max-w-xl text-mist">
                {feedback?.kind === 'timeout' && "Time ran out on that round. "}
                Solve this bonus puzzle to earn a life back, or restart the level from the beginning.
              </p>
            </div>

            {lastResult && !lastResult.correct && (
              <p role="status" className="flex items-center gap-2 rounded-2xl bg-coral/10 px-4 py-2 font-bold text-coral">
                <XCircle aria-hidden="true" className="size-5 shrink-0" />
                Not quite - here is a fresh puzzle. Take your time.
              </p>
            )}

            {(status === 'idle' || status === 'loading') && <LoadingSpinner label="Fishing out a recovery puzzle…" />}

            {status === 'failed' && (
              <div className="w-full max-w-lg">
                <ErrorNotice
                  title="Could not get a recovery puzzle"
                  message={recovery.error ?? 'Something went wrong.'}
                  onRetry={() => void loadRecoveryPuzzle()}
                  retryLabel="Get a new puzzle"
                />
              </div>
            )}

            {puzzle && (status === 'ready' || status === 'submitting') && (
              <>
                <FishPuzzle
                  image={puzzle.image}
                  question="Solve the puzzle in the picture and enter the number."
                  imageLabel="Recovery puzzle picture"
                />
                <AnswerForm
                  key={puzzle.challengeToken}
                  onSubmit={(answer) => void submitRecoveryAnswer(answer)}
                  disabled={status !== 'ready'}
                  submitting={status === 'submitting'}
                  submitLabel="Check my answer"
                />
              </>
            )}
          </>
        )}
      </motion.section>

      {status !== 'solved' && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn btn-secondary" onClick={handleRestart} disabled={restarting || status === 'submitting'}>
            <RefreshCcw aria-hidden="true" className="size-5" />
            {restarting ? 'Restarting…' : 'Restart level'}
          </button>
          <Link to="/dashboard" className="btn btn-secondary">
            <LayoutDashboard aria-hidden="true" className="size-5" />
            Dashboard
          </Link>
          <button type="button" className="btn btn-danger" onClick={() => setAbandonOpen(true)}>
            Abandon game
          </button>
        </div>
      )}

      <AbandonDialog
        open={abandonOpen}
        onClose={() => setAbandonOpen(false)}
        onAbandoned={() => {
          setLeaving(true)
          setAbandonOpen(false)
          navigate('/dashboard', { replace: true })
        }}
      />
    </div>
  )
}
