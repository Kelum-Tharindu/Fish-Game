import { Coins, Layers } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatPoints } from '../format'
import type { GameState } from '../types'
import LivesDisplay from './LivesDisplay'

interface GameHudProps {
  /** Latest server snapshot. Every number shown comes from here. */
  game: GameState
  lossCount: number
  /** The countdown (game or recovery), rendered by the page that owns the deadline. */
  timer?: ReactNode
  /** Trailing actions such as the exit menu button. */
  actions?: ReactNode
}

const DIFFICULTY_STYLE: Record<GameState['difficulty'], string> = {
  EASY: 'bg-turquoise/20 text-turquoise',
  MEDIUM: 'bg-gold/20 text-gold',
  HARD: 'bg-coral/20 text-coral',
  HARDEST: 'bg-fuchsia-400/20 text-fuchsia-300',
}

/** Difficulty, level, round, score and lives - a read-only view of server state. */
export default function GameHud({ game, lossCount, timer, actions }: GameHudProps) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 !p-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className={`badge ${DIFFICULTY_STYLE[game.difficulty]}`}>{game.difficulty}</span>
        <div className="flex items-center gap-2 font-bold" aria-label="Level and round">
          <Layers aria-hidden="true" className="size-5 text-mist" />
          <span>
            Level {game.currentLevel}
            <span className="text-mist">
              {' '}
              · Round {game.currentRound}/{game.totalRounds}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2 font-bold" aria-label="Current score">
          <Coins aria-hidden="true" className="size-5 text-gold" />
          <span className="tabular-nums" data-testid="hud-score">
            {formatPoints(game.currentScore)} pts
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <LivesDisplay remaining={game.remainingLives} lost={game.livesLost} lossCount={lossCount} />
        {timer}
        {actions}
      </div>
    </div>
  )
}
