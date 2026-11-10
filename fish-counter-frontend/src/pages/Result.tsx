import { ArrowRight, CheckCircle2, LayoutDashboard, PartyPopper, Trophy, XCircle } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useGame } from '../context/GameContext'
import { formatPoints } from '../format'

/**
 * Level-complete screen. Everything shown is data the backend returned with
 * the final answer (verdict, points, completed level, next level).
 */
export default function Result() {
  const { state, continueGame } = useGame()
  const navigate = useNavigate()
  // Freeze what was on screen when the page opened: pressing Continue clears
  // the game state, and the receipt must not vanish (or redirect) mid-click.
  const [receipt] = useState(() => ({
    completedLevel: state.completedLevel,
    feedback: state.feedback,
    difficulty: state.game?.difficulty ?? null,
  }))

  const { completedLevel, feedback, difficulty } = receipt
  if (!completedLevel) return <Navigate to="/dashboard" replace />

  function handleContinue() {
    void continueGame() // ROUND_LOADING for the next level, then the Game screen loads the puzzle
    navigate('/game')
  }

  return (
    <div className="page flex justify-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="card card-glow w-full max-w-2xl overflow-hidden !p-0 text-center"
      >
        <div className="relative">
          <img
            src="/images/result-celebration.jpg"
            alt=""
            aria-hidden="true"
            width={1600}
            height={900}
            className="aspect-[16/8] w-full object-cover [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
          />
        </div>

        <div className="relative -mt-16 px-6 pb-8 sm:px-10">
          <span className="mx-auto grid size-16 animate-pop place-items-center rounded-full bg-linear-to-b from-[#ffd866] to-[#f2a541] text-abyss shadow-[0_4px_0_#a8641c]">
            <PartyPopper aria-hidden="true" className="size-8" />
          </span>
          <h1 className="mt-3 text-4xl sm:text-5xl">Level {completedLevel.level} complete!</h1>
          {difficulty && <p className="eyebrow mt-1 text-turquoise">{difficulty}</p>}

          <dl className="mt-8 grid gap-4 text-left sm:grid-cols-2">
            <div className="stat-tile">
              <dt className="text-sm font-bold text-mist">Final answer</dt>
              <dd className="mt-1 flex items-center gap-2 text-xl font-extrabold">
                {feedback?.kind === 'correct' ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-6 text-turquoise" />
                    Correct
                  </>
                ) : (
                  <>
                    <XCircle aria-hidden="true" className="size-6 text-coral" />
                    Not correct
                  </>
                )}
              </dd>
            </div>
            <div className="stat-tile">
              <dt className="text-sm font-bold text-mist">Points for that round</dt>
              <dd className="mt-1 text-xl font-extrabold text-gold tabular-nums">
                +{formatPoints(feedback?.pointsAwarded ?? 0)}
              </dd>
            </div>
            <div className="stat-tile">
              <dt className="text-sm font-bold text-mist">Level score</dt>
              <dd className="mt-1 font-display text-4xl font-bold text-gold tabular-nums" data-testid="level-score">
                {formatPoints(completedLevel.score)}
              </dd>
            </div>
            <div className="stat-tile">
              <dt className="text-sm font-bold text-mist">Next unlocked level</dt>
              <dd className="mt-1 font-display text-4xl font-bold text-turquoise tabular-nums" data-testid="next-level">
                {completedLevel.nextLevel}
              </dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button type="button" className="btn btn-gold btn-lg btn-shine" onClick={handleContinue} autoFocus>
              Continue to level {completedLevel.nextLevel}
              <ArrowRight aria-hidden="true" className="size-5" />
            </button>
            <Link to="/dashboard" className="btn btn-secondary btn-lg">
              <LayoutDashboard aria-hidden="true" className="size-5" />
              Dashboard
            </Link>
          </div>
          <Link to="/leaderboard" className="link mt-5 inline-flex items-center gap-2">
            <Trophy aria-hidden="true" className="size-4" />
            See the leaderboard
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
