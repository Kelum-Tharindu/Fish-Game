import type {
  AnswerResponse,
  Difficulty,
  GameState,
  RecoveryAnswerRequest,
  RecoveryPuzzle,
  RecoveryResult,
  RoundResponse,
  StartGameRequest,
  SubmitAnswerRequest,
  TimeoutRequest,
} from '../types'
import { apiClient } from './axios'

/**
 * Game and recovery endpoints. Thin, typed wrappers: no state, no business
 * rules. Scoring, lives and deadlines are decided by the backend.
 */

/** POST /game/start. Omit `level` to start at the highest unlocked level. */
export async function startGame(difficulty: Difficulty, level?: number): Promise<GameState> {
  const body: StartGameRequest = level === undefined ? { difficulty } : { difficulty, level }
  const { data } = await apiClient.post<GameState>('/game/start', body)
  return data
}

/** GET /game/round - may start the server-side round deadline. */
export async function getRound(): Promise<RoundResponse> {
  const { data } = await apiClient.get<RoundResponse>('/game/round')
  return data
}

/** POST /game/answer - the challenge token is single-use. */
export async function submitAnswer(request: SubmitAnswerRequest): Promise<AnswerResponse> {
  const { data } = await apiClient.post<AnswerResponse>('/game/answer', request)
  return data
}

/** POST /game/timeout - `deadlineAt` must be the exact string the server issued. */
export async function timeoutRound(deadlineAt: string): Promise<GameState> {
  const body: TimeoutRequest = { deadlineAt }
  const { data } = await apiClient.post<GameState>('/game/timeout', body)
  return data
}

/** GET /game/resume - restores server state; may apply an expired timeout. */
export async function resumeGame(): Promise<GameState> {
  const { data } = await apiClient.get<GameState>('/game/resume')
  return data
}

/** POST /game/restart - only valid while recovery is required. */
export async function restartLevel(): Promise<GameState> {
  const { data } = await apiClient.post<GameState>('/game/restart')
  return data
}

/** POST /game/abandon -> 204. */
export async function abandonGame(): Promise<void> {
  await apiClient.post('/game/abandon')
}

/** GET /recovery/puzzle - image is an HTTP URL or a data: URI. */
export async function getRecoveryPuzzle(): Promise<RecoveryPuzzle> {
  const { data } = await apiClient.get<RecoveryPuzzle>('/recovery/puzzle')
  return data
}

/** POST /recovery/answer - a wrong answer consumes the token as well. */
export async function submitRecoveryAnswer(request: RecoveryAnswerRequest): Promise<RecoveryResult> {
  const { data } = await apiClient.post<RecoveryResult>('/recovery/answer', request)
  return data
}

/** The shape the game controller depends on - lets tests inject a fake. */
export interface GameApi {
  startGame: typeof startGame
  getRound: typeof getRound
  submitAnswer: typeof submitAnswer
  timeoutRound: typeof timeoutRound
  resumeGame: typeof resumeGame
  restartLevel: typeof restartLevel
  abandonGame: typeof abandonGame
  getRecoveryPuzzle: typeof getRecoveryPuzzle
  submitRecoveryAnswer: typeof submitRecoveryAnswer
}
