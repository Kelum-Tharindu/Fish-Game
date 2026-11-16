

import type {
  AnswerResponse,
  CompletedLevel,
  GameState,
  RecoveryPuzzle,
  RecoveryResult,
  RoundResponse,
} from '../types'

export type GameEvent =

  | { type: 'GAME_STARTED'; payload: GameState }
  | { type: 'GAME_RESUMED'; payload: GameState }

  | { type: 'GAME_SYNCED'; payload: GameState }
  | { type: 'GAME_ABANDONED' }
  | { type: 'LEVEL_RESTARTED'; payload: GameState }
  | { type: 'GAME_ERROR'; payload: string }

  | { type: 'ROUND_LOADING' }
  | { type: 'ROUND_LOADED'; payload: RoundResponse }
  | { type: 'ANSWER_SUBMITTING' }
  | { type: 'ANSWER_SUBMITTED'; payload: AnswerResponse }

  | { type: 'ROUND_TIMEOUT'; payload: { deadlineAt: string } }

  | { type: 'TIMEOUT_CONFIRMED'; payload: GameState }

  | { type: 'ROUND_RECONCILED'; payload: GameState }

  | { type: 'LIFE_LOST'; payload: { remainingLives: number } }
  | { type: 'LEVEL_COMPLETED'; payload: CompletedLevel }

  | { type: 'RECOVERY_REQUIRED' }
  | { type: 'RECOVERY_PUZZLE_LOADING' }
  | { type: 'RECOVERY_PUZZLE_LOADED'; payload: RecoveryPuzzle }
  | { type: 'RECOVERY_ANSWER_SUBMITTING' }
  | { type: 'RECOVERY_ANSWERED'; payload: RecoveryResult }
  | { type: 'RECOVERY_ERROR'; payload: string }
  | { type: 'RECOVERY_COMPLETED' }

export type GameEventType = GameEvent['type']

// Turn the server's answer into events the game can handle.
export function eventsForAnswer(response: AnswerResponse): GameEvent[] {
  const events: GameEvent[] = [{ type: 'ANSWER_SUBMITTED', payload: response }]

  if (!response.correct) {
    events.push({ type: 'LIFE_LOST', payload: { remainingLives: response.state.remainingLives } })
  }
  if (response.completedLevel) {
    events.push({ type: 'LEVEL_COMPLETED', payload: response.completedLevel })
  } else if (response.state.recoveryRequired) {
    events.push({ type: 'RECOVERY_REQUIRED' })
  }
  return events
}

export function eventsForTimeout(state: GameState): GameEvent[] {
  const events: GameEvent[] = [
    { type: 'TIMEOUT_CONFIRMED', payload: state },
    { type: 'LIFE_LOST', payload: { remainingLives: state.remainingLives } },
  ]
  if (state.recoveryRequired) events.push({ type: 'RECOVERY_REQUIRED' })
  return events
}

export function eventsForReconciliation(
  previous: GameState | null,
  next: GameState,
  cause: 'timeout' | 'unknown',
): GameEvent[] {
  const lostLife =
    previous !== null &&
    previous.difficulty === next.difficulty &&
    previous.currentLevel === next.currentLevel &&
    next.livesLost > previous.livesLost
  if (!lostLife) return [{ type: 'GAME_RESUMED', payload: next }]
  if (cause === 'timeout') return eventsForTimeout(next)

  const events: GameEvent[] = [
    { type: 'ROUND_RECONCILED', payload: next },
    { type: 'LIFE_LOST', payload: { remainingLives: next.remainingLives } },
  ]
  if (next.recoveryRequired) events.push({ type: 'RECOVERY_REQUIRED' })
  return events
}
