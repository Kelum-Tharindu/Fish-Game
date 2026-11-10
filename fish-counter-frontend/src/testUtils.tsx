import { render } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import type { GameApi } from './api/gameApi'
import { ApiError, friendlyMessage } from './api/axios'
import { AuthContext, type AuthContextValue } from './context/AuthContext'
import { GameProvider } from './context/GameContext'
import type {
  AnswerResponse,
  GameState,
  RecoveryPuzzle,
  RoundResponse,
  User,
} from './types'

/* ----------------------------------------------------------------- fixtures */

export const FUTURE_DEADLINE = '2099-01-01T00:00:30.000000Z'

export function makeGame(overrides: Partial<GameState> = {}): GameState {
  return {
    difficulty: 'EASY',
    currentLevel: 2,
    currentRound: 1,
    totalRounds: 2,
    remainingLives: 3,
    livesLost: 0,
    currentScore: 0,
    deadlineAt: null,
    status: 'IN_PROGRESS',
    recoveryRequired: false,
    ...overrides,
  }
}

export function makeRound(overrides: Partial<RoundResponse> = {}): RoundResponse {
  return {
    image: 'https://example.test/fish.png',
    question: 'How many fish are there?',
    challengeToken: 'token-1',
    deadlineAt: FUTURE_DEADLINE,
    ...overrides,
  }
}

export function makeAnswer(overrides: Partial<AnswerResponse> = {}): AnswerResponse {
  return {
    correct: true,
    pointsAwarded: 150.5,
    state: makeGame({ currentRound: 2, currentScore: 150.5 }),
    completedLevel: null,
    ...overrides,
  }
}

export function makePuzzle(overrides: Partial<RecoveryPuzzle> = {}): RecoveryPuzzle {
  return {
    image: 'https://example.test/banana.png',
    challengeToken: 'recovery-1',
    deadlineAt: FUTURE_DEADLINE,
    ...overrides,
  }
}

export const testUser: User = {
  id: 1,
  username: 'fish_player',
  role: 'ROLE_PLAYER',
  displayName: 'fish_player',
  email: null,
  avatar: null,
  googleAccount: false,
}

export function httpError(status: number, serverMessage?: string): ApiError {
  return new ApiError({
    kind: 'http',
    status,
    message: friendlyMessage(status, serverMessage ?? null),
    serverMessage: serverMessage ?? null,
  })
}

export function networkError(): ApiError {
  return new ApiError({ kind: 'network', status: null, message: 'Cannot reach the server.' })
}

/** A promise you resolve or reject by hand, to control request timing. */
export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Fake GameApi: every endpoint is a vi.fn() that throws unless a test sets it up. */
export function makeFakeApi(overrides: Partial<GameApi> = {}) {
  const unexpected = (name: string) =>
    vi.fn(() => Promise.reject(new Error(`Unexpected call to ${name}`)))
  return {
    startGame: unexpected('startGame'),
    getRound: unexpected('getRound'),
    submitAnswer: unexpected('submitAnswer'),
    timeoutRound: unexpected('timeoutRound'),
    resumeGame: unexpected('resumeGame'),
    restartLevel: unexpected('restartLevel'),
    abandonGame: unexpected('abandonGame'),
    getRecoveryPuzzle: unexpected('getRecoveryPuzzle'),
    submitRecoveryAnswer: unexpected('submitRecoveryAnswer'),
    ...overrides,
  } as { [K in keyof GameApi]: ReturnType<typeof vi.fn> & GameApi[K] }
}

/* ------------------------------------------------------------------ render */

interface RenderOptions {
  route?: string
  user?: User | null
  api?: GameApi
  auth?: Partial<AuthContextValue>
}

/** Renders a page inside a router, a fake auth context and a real game provider. */
export function renderApp(ui: ReactElement, options: RenderOptions = {}) {
  const { route = '/', user = testUser, api, auth } = options
  const authValue: AuthContextValue = {
    user,
    notice: null,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    updateUser: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(() => Promise.resolve(true)),
    ...auth,
  }
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext value={authValue}>
        <MemoryRouter initialEntries={[route]}>
          <GameProvider api={api}>{children}</GameProvider>
        </MemoryRouter>
      </AuthContext>
    )
  }
  return render(ui, { wrapper: Wrapper })
}
