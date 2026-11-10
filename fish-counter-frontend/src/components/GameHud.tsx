import { Coins, Layers } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatPoints } from '../format'
import { DIFFICULTY_THEME } from '../theme/difficulty'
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

/** Difficulty, level, round, score and lives - a read-only view of server state. */
export default function GameHud({ game, lossCount, timer, actions }: GameHudProps) {
  const theme = DIFFICULTY_THEME[game.difficulty]
  const Icon = theme.icon
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 border-white/15 !p-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className={`badge ${theme.badge}`}>
          <Icon aria-hidden="true" className="size-3.5" />
          {game.difficulty}
        </span>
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
          <span className="font-display text-lg text-gold tabular-nums" data-testid="hud-score">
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
