

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD', 'HARDEST'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export interface ApiErrorBody {
  status?: number
  message?: string
  timestamp?: string
}

export interface User {
  id: number

  username: string
  role: string

  displayName: string

  email: string | null

  avatar: string | null

  googleAccount: boolean
}

export type LoginUser = Pick<User, 'id' | 'username' | 'role'>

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

  expiresIn: number

  refreshExpiresIn: number
}

export interface LoginResponse extends LoginUser, TokenPair {}

export interface GoogleLoginRequest {
  credential: string
}

export type GameStatus = 'IN_PROGRESS' | 'RECOVERY_REQUIRED'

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

export interface RecoveryPuzzle {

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
  displayName: string
  email: string | null
  avatar: string | null
  googleAccount: boolean
  progress: DifficultyProgress[]
  history: LevelHistoryEntry[]
}

export interface LeaderboardEntry {
  rank: number
  username: string
  displayName: string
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
