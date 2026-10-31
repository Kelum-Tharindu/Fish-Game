/**
 * Shared request / response contracts for the Fish Counter REST API.
 *
 * These mirror the Spring Boot DTOs one-to-one (see FRONTEND_API_GUIDE.md and
 * the backend `dto` package). BigDecimal fields are serialised as JSON numbers;
 * `Instant` fields are ISO-8601 strings and are kept as strings so the exact
 * value can be echoed back to the server (e.g. in POST /game/timeout).
 */

/* ---------------------------------------------------------------- Common */

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD', 'HARDEST'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** Controller-handled error body. Security-filter errors may not match it. */
export interface ApiErrorBody {
  status?: number
  message?: string
  timestamp?: string
}

/* ------------------------------------------------------------------ Auth */

export interface User {
  id: number
  username: string
  role: string
}

export interface RegisterRequest {
  username: string
  password: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface CsrfToken {
  token: string
  headerName: string
  parameterName: string
}

export interface TokenPair {
  accessToken: string
  refreshToken: string
  tokenType: string
  /** Access-token lifetime in seconds. */
  expiresIn: number
  /** Refresh-token lifetime in seconds. */
  refreshExpiresIn: number
}

export interface LoginResponse extends User, TokenPair {}

/* ------------------------------------------------------------------ Game */

export type GameStatus = 'IN_PROGRESS' | 'RECOVERY_REQUIRED'

/** Shared game-state structure returned by start / resume / restart / timeout. */
export interface GameState {
  difficulty: Difficulty
  currentLevel: number
  currentRound: number
  totalRounds: number
  remainingLives: number
  livesLost: number
  currentScore: number
  deadlineAt: string | null
  status: GameStatus
  recoveryRequired: boolean
}

export interface StartGameRequest {
  difficulty: Difficulty
  level?: number
}

export interface RoundResponse {
  image: string
  question: string
  /** One-use token; must be echoed back with the answer. */
  challengeToken: string
  deadlineAt: string
}

export interface SubmitAnswerRequest {
  challengeToken: string
  answer: number
}

export interface CompletedLevel {
  level: number
  score: number
  nextLevel: number
}

export interface AnswerResponse {
  correct: boolean
  pointsAwarded: number
  state: GameState
  completedLevel: CompletedLevel | null
}

export interface TimeoutRequest {
  deadlineAt: string
}

/* -------------------------------------------------------------- Recovery */

export interface RecoveryPuzzle {
  /** HTTP URL or `data:image/png;base64,...` URI. */
  image: string
  challengeToken: string
  deadlineAt: string
}

export interface RecoveryAnswerRequest {
  challengeToken: string
  answer: number
}

export interface RecoveryResult {
  correct: boolean
  remainingLives: number
  recoveryRequired: boolean
}

/* ------------------------------------------------- Profile & leaderboard */

export type AttemptStatus = 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'

export interface DifficultyProgress {
  difficulty: Difficulty
  highestLevel: number
  totalScore: number
}

export interface LevelHistoryEntry {
  difficulty: Difficulty
  level: number
  status: AttemptStatus
  livesLost: number
  score: number
  startedAt: string
  endedAt: string | null
}

export interface PlayerProfile {
  id: number
  username: string
  progress: DifficultyProgress[]
  history: LevelHistoryEntry[]
}

export interface LeaderboardEntry {
  rank: number
  username: string
  highestLevel: number
  totalScore: number
}

export interface LeaderboardPage {
  difficulty: Difficulty
  entries: LeaderboardEntry[]
  page: number
  totalPages: number
  totalEntries: number
}
