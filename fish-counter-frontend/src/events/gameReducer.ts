

import type {
  CompletedLevel,
  GameState,
  RecoveryPuzzle,
  RecoveryResult,
  RoundResponse,
} from '../types'
import type { GameEvent } from './gameEvents'

export type GamePhase =
  | 'idle'                      
  | 'loading'                                                 
  | 'ready'                                     
  | 'submitting'                            
  | 'timingOut'                                              
  | 'feedback'                                                 
  | 'levelComplete'                        
  | 'recovery'                 
  | 'error'

export interface RoundFeedback {

  kind: 'correct' | 'incorrect' | 'timeout' | 'lifeLost'

  pointsAwarded: number
}

export type RecoveryStatus = 'idle' | 'loading' | 'ready' | 'submitting' | 'solved' | 'failed'

export interface RecoveryUiState {
  status: RecoveryStatus
  puzzle: RecoveryPuzzle | null

  lastResult: RecoveryResult | null
  error: string | null
}

export interface GameUiState {
  phase: GamePhase

  game: GameState | null

  round: RoundResponse | null
  feedback: RoundFeedback | null
  completedLevel: CompletedLevel | null
  recovery: RecoveryUiState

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

// Each event changes the game state that React displays.
export function gameReducer(state: GameUiState, event: GameEvent): GameUiState {
  switch (event.type) {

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
        round: null,                                
        feedback: {
          kind: event.payload.correct ? 'correct' : 'incorrect',
          pointsAwarded: event.payload.pointsAwarded,
        },
      }

    case 'ROUND_TIMEOUT':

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

    case 'LIFE_LOST':
      if (!state.game) return state
      return {
        ...state,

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

      const unhandled: never = event
      return unhandled
    }
  }
}
