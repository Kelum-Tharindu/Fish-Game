/**
 * EVENT-DRIVEN GAME ARCHITECTURE - the vocabulary.
 *
 *   Player interaction / timer / HTTP response
 *        -> typed GameEvent                       (this file)
 *        -> pure reducer transition               (gameReducer.ts)
 *        -> side effect + REST call               (useGameController.ts)
 *        -> result GameEvent(s) -> re-render
 *
 * Every state change in the game is described by one member of this
 * discriminated union. Events that report a server outcome are only created
 * AFTER the backend has answered; nothing is "optimistically" assumed.
 */
import type {
  AnswerResponse,
  CompletedLevel,
  GameState,
  RecoveryPuzzle,
  RecoveryResult,
  RoundResponse,
} from '../types'

export type GameEvent =
  /* ---- session / lifecycle ------------------------------------------- */
  | { type: 'GAME_STARTED'; payload: GameState }
  | { type: 'GAME_RESUMED'; payload: GameState }
  /** Refresh the server snapshot without changing the screen the player is on. */
  | { type: 'GAME_SYNCED'; payload: GameState }
  | { type: 'GAME_ABANDONED' }
  | { type: 'LEVEL_RESTARTED'; payload: GameState }
  | { type: 'GAME_ERROR'; payload: string }
  /* ---- a round --------------------------------------------------------- */
  | { type: 'ROUND_LOADING' }
  | { type: 'ROUND_LOADED'; payload: RoundResponse }
  | { type: 'ANSWER_SUBMITTING' }
  | { type: 'ANSWER_SUBMITTED'; payload: AnswerResponse }
  /** The client countdown reached the server deadline. */
  | { type: 'ROUND_TIMEOUT'; payload: { deadlineAt: string } }
  /** The server confirmed the timeout and returned the updated game state. */
  | { type: 'TIMEOUT_CONFIRMED'; payload: GameState }
  /** A life was lost while an outcome was uncertain; state re-read via /game/resume. */
  | { type: 'ROUND_RECONCILED'; payload: GameState }
  /* ---- consequences derived from server responses ---------------------- */
  | { type: 'LIFE_LOST'; payload: { remainingLives: number } }
  | { type: 'LEVEL_COMPLETED'; payload: CompletedLevel }
  /* ---- recovery -------------------------------------------------------- */
  | { type: 'RECOVERY_REQUIRED' }
  | { type: 'RECOVERY_PUZZLE_LOADING' }
  | { type: 'RECOVERY_PUZZLE_LOADED'; payload: RecoveryPuzzle }
  | { type: 'RECOVERY_ANSWER_SUBMITTING' }
  | { type: 'RECOVERY_ANSWERED'; payload: RecoveryResult }
  | { type: 'RECOVERY_ERROR'; payload: string }
  | { type: 'RECOVERY_COMPLETED' }

export type GameEventType = GameEvent['type']

/* ------------------------------------------------------------------------
 * Response -> events. These pure mappers are the "Result Event" step of the
 * flow: one backend response can imply several domain events, dispatched in
 * order. Keeping them pure makes the mapping trivial to test and to explain.
 * --------------------------------------------------------------------- */

/** POST /game/answer response -> events. */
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

/** POST /game/timeout response (or a resume that applied the timeout) -> events. */
export function eventsForTimeout(state: GameState): GameEvent[] {
  const events: GameEvent[] = [
    { type: 'TIMEOUT_CONFIRMED', payload: state },
    { type: 'LIFE_LOST', payload: { remainingLives: state.remainingLives } },
  ]
  if (state.recoveryRequired) events.push({ type: 'RECOVERY_REQUIRED' })
  return events
}

/**
 * GET /game/resume used to settle an uncertain outcome (409 / network error).
 *
 * If the server's lives-lost counter went up within the same level, a life was
 * lost while we were waiting. When the cause is known to be the deadline it is
 * presented as a timeout; otherwise as a neutral "reconciled" life loss, so the
 * UI never claims a reason the client cannot know. Anything else is a plain
 * state restore.
 */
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
