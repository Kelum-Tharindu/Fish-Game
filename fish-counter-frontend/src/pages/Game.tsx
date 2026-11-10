import { ArrowRight, CheckCircle2, Clock, DoorOpen, HeartCrack, XCircle } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import AbandonDialog from '../components/AbandonDialog'
import AnswerForm from '../components/AnswerForm'
import ConfirmDialog from '../components/ConfirmDialog'
import ErrorNotice from '../components/ErrorNotice'
import FishPuzzle from '../components/FishPuzzle'
import GameHud from '../components/GameHud'
import GameTimer from '../components/GameTimer'
import LoadingSpinner from '../components/LoadingSpinner'
import { useGame } from '../context/GameContext'
import type { RoundFeedback } from '../events/gameReducer'
import { formatPoints } from '../format'

/**
 * The gameplay screen. It only renders `state` and forwards player/timer
 * events to the game controller - it contains no game rules and makes no
 * HTTP calls itself.
 *
 *   click / Enter  -> submitAnswer(n)      -> ANSWER_SUBMITTING ... ANSWER_SUBMITTED
 *   timer expiry   -> handleRoundTimeout() -> ROUND_TIMEOUT ... TIMEOUT_CONFIRMED
 *   Continue click -> continueGame()       -> ROUND_LOADING ... ROUND_LOADED
 */
export default function Game() {
  const { state, resumeGame, loadRound, submitAnswer, handleRoundTimeout, continueGame, retry } = useGame()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [abandonOpen, setAbandonOpen] = useState(false)
  const [noActiveGame, setNoActiveGame] = useState(false)
  // Set when the player abandons: skip the "restore game" request the idle state would trigger.
  const [leaving, setLeaving] = useState(false)

  const { phase, game, round, feedback, error, lifeLossCount } = state

  // Restore state after a reload / direct visit, and fetch the puzzle whenever
  // the state machine is waiting for one. Both calls are de-duplicated by the
  // controller, so React Strict Mode's double effect makes one request.
  useEffect(() => {
    if (phase === 'idle') {
      if (leaving) return
      void resumeGame().then((resumed) => {
        if (!resumed) setNoActiveGame(true)
      })
    } else if (phase === 'loading') {
      void loadRound()
    }
  }, [phase, leaving, resumeGame, loadRound])

  // State-driven navigation: other screens take over when the phase says so.
  if (phase === 'levelComplete') return <Navigate to="/result" replace />
  if (phase === 'recovery') return <Navigate to="/recovery" replace />

  if (phase === 'idle') {
    return noActiveGame ? (
      <div className="page flex justify-center">
        <div className="card max-w-lg text-center">
          <h1 className="text-3xl">No game in progress</h1>
          <p className="mt-2 text-mist">Start a new dive from the difficulty screen.</p>
          <Link to="/difficulty" className="btn btn-primary btn-lg mt-6">
            Choose difficulty
          </Link>
        </div>
      </div>
    ) : (
      <div className="page">
        <LoadingSpinner label="Restoring your game…" />
      </div>
    )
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

  const answering = phase === 'ready' || phase === 'submitting' || phase === 'timingOut'

  return (
    <div className="page max-w-4xl">
      {game && (
        <GameHud
          game={game}
          lossCount={lifeLossCount}
          timer={
            answering && round ? (
              <GameTimer deadlineAt={round.deadlineAt} onExpire={(deadline) => void handleRoundTimeout(deadline)} />
            ) : (
              <GameTimer deadlineAt={null} />
            )
          }
          actions={
            <button
              type="button"
              className="btn btn-secondary px-3 sm:px-5"
              aria-label="Exit"
              onClick={() => setMenuOpen(true)}
            >
              <DoorOpen aria-hidden="true" className="size-5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          }
        />
      )}

      <motion.section
        key={phase === 'feedback' ? 'feedback' : (round?.challengeToken ?? phase)}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        aria-label="Puzzle"
        className="card mt-6 flex flex-col items-center gap-6 sm:p-8"
      >
        {phase === 'loading' && <LoadingSpinner label="Fetching your puzzle…" />}

        {answering && round && (
          <>
            <FishPuzzle image={round.image} question={round.question} />
            {phase === 'timingOut' && (
              <p role="status" className="flex items-center gap-2 text-lg font-extrabold text-coral">
                <Clock aria-hidden="true" className="size-5" />
                Time's up! Checking with the server…
              </p>
            )}
            <AnswerForm
              key={round.challengeToken}
              onSubmit={(answer) => void submitAnswer(answer)}
              disabled={phase !== 'ready'}
              submitting={phase === 'submitting'}
            />
          </>
        )}

        {phase === 'feedback' && feedback && game && (
          <FeedbackPanel feedback={feedback} remainingLives={game.remainingLives} onContinue={() => void continueGame()} />
        )}
      </motion.section>

      {/* Exit menu: the server-side clock does NOT pause while this is open. */}
      <ConfirmDialog
        open={menuOpen}
        title="Leave the game screen?"
        description={
          <>
            Your game is saved on the server, but the round timer keeps running there. If it runs out while
            you are away, you will lose a life.
          </>
        }
        confirmLabel="Abandon game…"
        cancelLabel="Keep playing"
        tone="danger"
        onConfirm={() => {
          setMenuOpen(false)
          setAbandonOpen(true)
        }}
        onCancel={() => setMenuOpen(false)}
      >
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
          Back to dashboard
        </button>
      </ConfirmDialog>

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

function FeedbackPanel({
  feedback,
  remainingLives,
  onContinue,
}: {
  feedback: RoundFeedback
  remainingLives: number
  onContinue: () => void
}) {
  const lives = `${remainingLives} ${remainingLives === 1 ? 'life' : 'lives'} left`
  const view = {
    correct: {
      Icon: CheckCircle2,
      tone: 'text-turquoise',
      title: 'Correct!',
      text: `You earned ${formatPoints(feedback.pointsAwarded)} points.`,
    },
    incorrect: {
      Icon: XCircle,
      tone: 'text-coral',
      title: 'Not quite',
      text: `That was not the right answer, so you lost a life. ${lives}.`,
    },
    timeout: {
      Icon: Clock,
      tone: 'text-coral',
      title: "Time's up!",
      text: `The round ran out of time and you lost a life. ${lives}.`,
    },
    lifeLost: {
      Icon: HeartCrack,
      tone: 'text-coral',
      title: 'A life was lost',
      text: `The round ended before your answer could be confirmed. ${lives}.`,
    },
  }[feedback.kind]

  return (
    <div role="status" className="flex w-full max-w-md flex-col items-center gap-3 py-4 text-center">
      <view.Icon aria-hidden="true" className={`size-16 animate-pop ${view.tone}`} />
      <h2 className={`text-4xl ${view.tone}`}>{view.title}</h2>
      <p className="text-lg text-mist">{view.text}</p>
      <button type="button" className="btn btn-primary btn-lg mt-3 w-full" onClick={onContinue} autoFocus>
        Continue
        <ArrowRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}
