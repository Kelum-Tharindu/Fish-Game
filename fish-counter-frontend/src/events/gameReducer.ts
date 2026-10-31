/**
 * EVENT-DRIVEN GAME ARCHITECTURE - deterministic state transitions.
 *
 * `gameReducer` is a PURE function: no API calls, no timers, no mutation.
 * It only answers "given this state and this event, what does the screen
 * look like next?". All server-owned numbers (lives, score, deadlines) are
 * copied from events that carry server responses; nothing is computed here.
 *
 * Transition guard: an event that is not valid for the current phase returns
 * the SAME state object. That makes late or duplicated asynchronous results
 * (e.g. a stale answer response arriving after the player restarted) harmless.
 *
 *   idle -> loading -> ready -> submitting -> feedback -> loading ...
 *                        |                       |
 *                        +-> timingOut ----------+--> levelComplete
 *                                                +--> recovery -> loading
 */
import type {
  CompletedLevel,
  GameState,
  RecoveryPuzzle,
  RecoveryResult,
  RoundResponse,
} from '../types'
import type { GameEvent } from './gameEvents'

export type GamePhase =
  | 'idle' // nothing loaded yet
  | 'loading' // waiting for the current round from the server
  | 'ready' // puzzle on screen, answer accepted
  | 'submitting' // answer request in flight
  | 'timingOut' // deadline passed, timeout request in flight
  | 'feedback' // server verdict on the last round is on screen
  | 'levelComplete' // a level was finished
  | 'recovery' // no lives left
  | 'error'

export interface RoundFeedback {
  /** 'lifeLost' = a life was lost while the outcome was uncertain (cause unknown). */
  kind: 'correct' | 'incorrect' | 'timeout' | 'lifeLost'
  /** Points awarded by the backend for this round (0 when not correct). */
  pointsAwarded: number
}

export type RecoveryStatus = 'idle' | 'loading' | 'ready' | 'submitting' | 'solved' | 'failed'

export interface RecoveryUiState {
  status: RecoveryStatus
  puzzle: RecoveryPuzzle | null
  /** Verdict of the most recent attempt; kept while the next puzzle loads. */
  lastResult: RecoveryResult | null
  error: string | null
}

export interface GameUiState {
  phase: GamePhase
  /** Latest server snapshot of the game. */
  game: GameState | null
  /** Current puzzle incl. the one-use challenge token (memory only). */
  round: RoundResponse | null
  feedback: RoundFeedback | null
  completedLevel: CompletedLevel | null
  recovery: RecoveryUiState
  /** Increments on every LIFE_LOST so the UI can animate it. */
  lifeLossCount: number
  error: string | null
}

export const initialRecoveryState: RecoveryUiState = {
  status: 'idle',
  puzzle: null,
  lastResult: null,
  error: null,
}

export const initialGameState: GameUiState = {
  phase: 'idle',
  game: null,
  round: null,
  feedback: null,
  completedLevel: null,
  recovery: initialRecoveryState,
  lifeLossCount: 0,
  error: null,
}

/** Fresh screen state for a server snapshot (start / resume / restart). */
function fromSnapshot(state: GameUiState, game: GameState): GameUiState {
  return {
    ...initialGameState,
    game,
    phase: game.recoveryRequired ? 'recovery' : 'loading',
    lifeLossCount: state.lifeLossCount,
  }
}

function includes<T>(allowed: readonly T[], value: T): boolean {
  return allowed.includes(value)
}

export function gameReducer(state: GameUiState, event: GameEvent): GameUiState {
  switch (event.type) {
    /* ---------------------------------------------------- lifecycle */
    case 'GAME_STARTED':
    case 'GAME_RESUMED':
    case 'LEVEL_RESTARTED':
      return fromSnapshot(state, event.payload)

    case 'GAME_SYNCED':
      return { ...state, game: event.payload }

    case 'GAME_ABANDONED':
      return { ...initialGameState }

    case 'GAME_ERROR':
      return { ...state, phase: 'error', error: event.payload }

    /* ------------------------------------------------------- rounds */
    case 'ROUND_LOADING':
      if (!includes<GamePhase>(['idle', 'loading', 'feedback', 'levelComplete', 'error'], state.phase)) {
        return state
      }
      return {
        ...state,
        phase: 'loading',
        round: null,
        feedback: null,
        completedLevel: null,
        error: null,
      }

    case 'ROUND_LOADED':
      if (state.phase !== 'loading') return state
      return {
        ...state,
        phase: 'ready',
        round: event.payload,
        // The server's snapshot has no deadline until the round is issued.
        game: state.game && { ...state.game, deadlineAt: event.payload.deadlineAt },
        error: null,
      }

    case 'ANSWER_SUBMITTING':
      if (state.phase !== 'ready' || !state.round) return state
      return { ...state, phase: 'submitting', error: null }

    case 'ANSWER_SUBMITTED':
      if (state.phase !== 'submitting') return state
      return {
        ...state,
        phase: 'feedback',
        game: event.payload.state,
        round: null, // the challenge token is spent
        feedback: {
          kind: event.payload.correct ? 'correct' : 'incorrect',
          pointsAwarded: event.payload.pointsAwarded,
        },
      }

    case 'ROUND_TIMEOUT':
      // Only the deadline currently on screen can time out, and only once:
      // a second ROUND_TIMEOUT finds the phase already 'timingOut' and is ignored.
      if (state.phase !== 'ready' || state.round?.deadlineAt !== event.payload.deadlineAt) {
        return state
      }
      return { ...state, phase: 'timingOut' }

    case 'TIMEOUT_CONFIRMED':
    case 'ROUND_RECONCILED':
      if (!includes<GamePhase>(['timingOut', 'submitting', 'ready', 'loading', 'error'], state.phase)) {
        return state
      }
      return {
        ...state,
        phase: 'feedback',
        game: event.payload,
        round: null,
        feedback: {
          kind: event.type === 'TIMEOUT_CONFIRMED' ? 'timeout' : 'lifeLost',
          pointsAwarded: 0,
        },
        error: null,
      }

    /* ------------------------------- consequences of server responses */
    case 'LIFE_LOST':
      if (!state.game) return state
      return {
        ...state,
        // Always the server's number - never "previous minus one".
        game: { ...state.game, remainingLives: event.payload.remainingLives },
        lifeLossCount: state.lifeLossCount + 1,
      }

    case 'LEVEL_COMPLETED':
      if (state.phase !== 'feedback') return state
      return { ...state, phase: 'levelComplete', completedLevel: event.payload }

    case 'RECOVERY_REQUIRED':
      if (state.phase === 'idle' || state.phase === 'recovery') return state
      return {
        ...state,
        phase: 'recovery',
        round: null,
        recovery: initialRecoveryState,
      }

    /* ----------------------------------------------------- recovery */
    case 'RECOVERY_PUZZLE_LOADING':
      if (state.phase !== 'recovery') return state
      return {
        ...state,
        recovery: { ...state.recovery, status: 'loading', puzzle: null, error: null },
      }

    case 'RECOVERY_PUZZLE_LOADED':
      if (state.phase !== 'recovery' || state.recovery.status !== 'loading') return state
      return {
        ...state,
        recovery: { ...state.recovery, status: 'ready', puzzle: event.payload, error: null },
      }

    case 'RECOVERY_ANSWER_SUBMITTING':
      if (state.phase !== 'recovery' || state.recovery.status !== 'ready') return state
      return { ...state, recovery: { ...state.recovery, status: 'submitting' } }

    case 'RECOVERY_ANSWERED': {
      if (state.phase !== 'recovery' || state.recovery.status !== 'submitting') return state
      const result: RecoveryResult = event.payload
      return {
        ...state,
        game:
          state.game &&
          (result.correct
            ? {
                ...state.game,
                remainingLives: result.remainingLives,
                recoveryRequired: result.recoveryRequired,
                status: result.recoveryRequired ? 'RECOVERY_REQUIRED' : 'IN_PROGRESS',
              }
            : state.game),
        recovery: {
          // A spent token cannot be reused: a wrong answer sends the player
          // back to 'idle' so a brand-new puzzle must be requested.
          status: result.correct ? 'solved' : 'idle',
          puzzle: null,
          lastResult: result,
          error: null,
        },
      }
    }

    case 'RECOVERY_ERROR':
      if (state.phase !== 'recovery') return state
      return {
        ...state,
        recovery: { ...state.recovery, status: 'failed', puzzle: null, error: event.payload },
      }

    case 'RECOVERY_COMPLETED':
      if (state.phase !== 'recovery' || state.recovery.status !== 'solved') return state
      return {
        ...state,
        phase: 'loading',
        round: null,
        feedback: null,
        recovery: initialRecoveryState,
      }

    default: {
      // Compile-time exhaustiveness: adding a GameEvent without handling it
      // here becomes a type error.
      const unhandled: never = event
      return unhandled
    }
  }
}
