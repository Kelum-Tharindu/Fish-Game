import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  deferred,
  FUTURE_DEADLINE,
  httpError,
  makeAnswer,
  makeFakeApi,
  makeGame,
  makePuzzle,
  makeRound,
  networkError,
  renderApp,
} from '../testUtils'
import type { GameApi } from '../api/gameApi'
import Dashboard from './Dashboard'
import Game from './Game'
import Recovery from './Recovery'
import Result from './Result'

// The Dashboard also loads the player's progress; keep it off the network.
vi.mock('../api/playerApi', () => ({
  getProfile: vi.fn(() => Promise.resolve({ id: 1, username: 'fish_player', progress: [], history: [] })),
  getLeaderboard: vi.fn(),
}))

function renderGame(overrides: Partial<GameApi> = {}, route = '/game') {
  const api = makeFakeApi({
    resumeGame: vi.fn(() => Promise.resolve(makeGame())),
    getRound: vi.fn(() => Promise.resolve(makeRound())),
    ...overrides,
  })
  renderApp(
    <Routes>
      <Route path="/game" element={<Game />} />
      <Route path="/recovery" element={<Recovery />} />
      <Route path="/result" element={<Result />} />
      <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
    </Routes>,
    { route, api },
  )
  return api
}

async function waitForPuzzle() {
  return screen.findByLabelText('Your answer')
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Game screen - loading and display', () => {
  it('restores the game from the server, then loads and shows the puzzle', async () => {
    const api = renderGame()

    expect(screen.getByRole('status')).toHaveTextContent(/restoring your game/i)
    await waitForPuzzle()

    expect(api.resumeGame).toHaveBeenCalledTimes(1)
    expect(api.getRound).toHaveBeenCalledTimes(1) // Strict-mode safe: one request per round
    expect(screen.getByText('How many fish are there?')).toBeInTheDocument()
    expect(screen.getByText('EASY')).toBeInTheDocument()
    expect(screen.getByText(/level 2/i)).toBeInTheDocument()
    expect(screen.getByText(/round 1\/2/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '3 lives remaining' })).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent(/\d+s/)
    expect(screen.getByRole('img', { name: /puzzle picture/i })).toHaveAttribute('src', 'https://example.test/fish.png')
  })

  it('shows a friendly page when there is no active game', async () => {
    renderGame({ resumeGame: vi.fn(() => Promise.reject(httpError(404, 'No active game'))) })
    expect(await screen.findByRole('heading', { name: /no game in progress/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /choose difficulty/i })).toHaveAttribute('href', '/difficulty')
  })

  it('shows a retryable error when the puzzle service is unavailable', async () => {
    const user = userEvent.setup()
    const getRound = vi
      .fn()
      .mockRejectedValueOnce(httpError(502, 'Fish puzzle service unavailable'))
      .mockResolvedValue(makeRound())
    renderGame({ getRound })

    expect(await screen.findByRole('alert')).toHaveTextContent(/puzzle service/i)
    await user.click(screen.getByRole('button', { name: /try again/i }))

    await waitForPuzzle()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Game screen - answering', () => {
  it('submits with the keyboard, shows the server verdict and continues to the next round', async () => {
    const user = userEvent.setup()
    const getRound = vi
      .fn()
      .mockResolvedValueOnce(makeRound())
      .mockResolvedValueOnce(makeRound({ challengeToken: 'token-2', question: 'How many fish are there?' }))
    const submitAnswer = vi.fn(() =>
      Promise.resolve(
        makeAnswer({
          pointsAwarded: 150.5,
          state: makeGame({ currentRound: 2, currentScore: 150.5 }),
        }),
      ),
    )
    renderGame({ getRound, submitAnswer })

    await user.type(await waitForPuzzle(), '4{Enter}')

    expect(submitAnswer).toHaveBeenCalledWith({ challengeToken: 'token-1', answer: 4 })
    expect(await screen.findByRole('heading', { name: 'Correct!' })).toBeInTheDocument()
    expect(screen.getByText(/you earned 150\.5 points/i)).toBeInTheDocument()
    expect(screen.getByTestId('hud-score')).toHaveTextContent('150.5 pts') // from the server state
    expect(screen.getByText(/round 2\/2/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    await waitForPuzzle()
    expect(submitAnswer).toHaveBeenCalledTimes(1)
    expect(getRound).toHaveBeenCalledTimes(2)
  })

  it('disables the form while the request is pending and prevents duplicate submissions', async () => {
    const user = userEvent.setup()
    const pending = deferred<ReturnType<typeof makeAnswer>>()
    const submitAnswer = vi.fn(() => pending.promise)
    renderGame({ submitAnswer })

    const input = await waitForPuzzle()
    await user.type(input, '4')
    await user.click(screen.getByRole('button', { name: /submit answer/i }))

    const checking = await screen.findByRole('button', { name: /checking/i })
    expect(checking).toBeDisabled()
    expect(input).toBeDisabled()
    await user.click(checking) // a second click while pending does nothing
    expect(submitAnswer).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve(makeAnswer()))
    expect(await screen.findByRole('heading', { name: 'Correct!' })).toBeInTheDocument()
  })

  it('rejects non-numeric input on the client', async () => {
    const user = userEvent.setup()
    const submitAnswer = vi.fn()
    renderGame({ submitAnswer })

    await user.type(await waitForPuzzle(), 'abc{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(/whole number/i)
    expect(submitAnswer).not.toHaveBeenCalled()
  })

  it('wrong answer: shows the lost life from the server state', async () => {
    const user = userEvent.setup()
    renderGame({
      submitAnswer: vi.fn(() =>
        Promise.resolve(
          makeAnswer({
            correct: false,
            pointsAwarded: 0,
            state: makeGame({ remainingLives: 2, livesLost: 1 }),
          }),
        ),
      ),
    })

    await user.type(await waitForPuzzle(), '9{Enter}')

    expect(await screen.findByRole('heading', { name: 'Not quite' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '2 lives remaining' })).toBeInTheDocument()
    expect(screen.getByText(/lost a life/i)).toBeInTheDocument()
  })

  it('out of lives: moves to the recovery screen', async () => {
    const user = userEvent.setup()
    const exhausted = makeGame({ remainingLives: 0, livesLost: 3, recoveryRequired: true, status: 'RECOVERY_REQUIRED' })
    renderGame({
      submitAnswer: vi.fn(() => Promise.resolve(makeAnswer({ correct: false, pointsAwarded: 0, state: exhausted }))),
      getRecoveryPuzzle: vi.fn(() => Promise.resolve(makePuzzle())),
    })

    await user.type(await waitForPuzzle(), '9{Enter}')

    expect(await screen.findByRole('heading', { name: /out of lives/i })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /recovery puzzle picture/i })).toBeInTheDocument()
  })

  it('level complete: shows the result screen with backend data and continues', async () => {
    const user = userEvent.setup()
    const next = makeGame({ currentLevel: 3, totalRounds: 3, currentRound: 1 })
    const getRound = vi
      .fn()
      .mockResolvedValueOnce(makeRound())
      .mockResolvedValueOnce(makeRound({ challengeToken: 'next-level' }))
    renderGame({
      getRound,
      submitAnswer: vi.fn(() =>
        Promise.resolve(
          makeAnswer({ pointsAwarded: 181.5, state: next, completedLevel: { level: 2, score: 557, nextLevel: 3 } }),
        ),
      ),
    })

    await user.type(await waitForPuzzle(), '4{Enter}')

    expect(await screen.findByRole('heading', { name: 'Level 2 complete!' })).toBeInTheDocument()
    expect(screen.getByTestId('level-score')).toHaveTextContent('557')
    expect(screen.getByTestId('next-level')).toHaveTextContent('3')
    expect(screen.getByText('+181.5')).toBeInTheDocument()
    expect(screen.getByText('Correct')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /continue to level 3/i }))
    expect(await screen.findByLabelText('Your answer')).toBeInTheDocument()
    expect(screen.getByText(/level 3/i)).toBeInTheDocument()
  })

  it('a network failure never pretends the answer was accepted, and does not resubmit', async () => {
    const user = userEvent.setup()
    const unchanged = makeGame({ deadlineAt: FUTURE_DEADLINE })
    const submitAnswer = vi.fn(() => Promise.reject(networkError()))
    const resumeGame = vi
      .fn()
      .mockResolvedValueOnce(makeGame()) // initial restore
      .mockResolvedValue(unchanged) // reconciliation after the failure
    renderGame({ submitAnswer, resumeGame })

    await user.type(await waitForPuzzle(), '4{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(/answer was not received/i)
    expect(submitAnswer).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'Correct!' })).not.toBeInTheDocument()
  })
})

describe('Game screen - timer events', () => {
  it('sends the exact server deadline to /game/timeout when the countdown ends, then shows the lost life', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const deadline = new Date(Date.now() + 2_000).toISOString().replace('Z', '456Z')
    const timeoutRound = vi.fn(() => Promise.resolve(makeGame({ remainingLives: 2, livesLost: 1 })))
    renderGame({
      getRound: vi.fn(() => Promise.resolve(makeRound({ deadlineAt: deadline }))),
      timeoutRound,
    })
    await screen.findByLabelText('Your answer')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_600)
    })

    expect(timeoutRound).toHaveBeenCalledTimes(1)
    expect(timeoutRound).toHaveBeenCalledWith(deadline)
    expect(await screen.findByRole('heading', { name: /time's up/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '2 lives remaining' })).toBeInTheDocument()
  })

  it('locks the answer form as soon as the countdown ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const timeout = deferred<ReturnType<typeof makeGame>>()
    renderGame({
      getRound: vi.fn(() => Promise.resolve(makeRound({ deadlineAt: new Date(Date.now() + 1_000).toISOString() }))),
      timeoutRound: vi.fn(() => timeout.promise),
    })
    const input = await screen.findByLabelText('Your answer')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500)
    })

    expect(input).toBeDisabled()
    expect(screen.getByText(/time's up! checking with the server/i)).toBeInTheDocument()
    await act(async () => timeout.resolve(makeGame({ remainingLives: 2, livesLost: 1 })))
  })
})

describe('Game screen - exit and abandon', () => {
  it('abandon asks for confirmation first, then calls the API and returns to the dashboard', async () => {
    const user = userEvent.setup()
    const abandonGame = vi.fn(() => Promise.resolve())
    renderGame({ abandonGame })
    await waitForPuzzle()

    await user.click(screen.getByRole('button', { name: /exit/i }))
    const menu = screen.getByRole('dialog', { name: /leave the game screen/i })
    expect(menu).toHaveTextContent(/timer keeps running/i)

    await user.click(within(menu).getByRole('button', { name: /abandon game/i }))
    const confirm = screen.getByRole('dialog', { name: /abandon this game/i })
    expect(abandonGame).not.toHaveBeenCalled() // nothing is sent before confirming

    await user.click(within(confirm).getByRole('button', { name: /^abandon game$/i }))

    await waitFor(() => expect(abandonGame).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument()
  })

  it('cancelling the abandon dialog keeps the game', async () => {
    const user = userEvent.setup()
    const abandonGame = vi.fn()
    renderGame({ abandonGame })
    await waitForPuzzle()

    await user.click(screen.getByRole('button', { name: /exit/i }))
    await user.click(screen.getByRole('button', { name: /abandon game/i }))
    await user.click(screen.getByRole('button', { name: /keep playing/i }))

    expect(abandonGame).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the error inside the dialog when abandoning fails', async () => {
    const user = userEvent.setup()
    renderGame({ abandonGame: vi.fn(() => Promise.reject(httpError(500))) })
    await waitForPuzzle()

    await user.click(screen.getByRole('button', { name: /exit/i }))
    await user.click(screen.getByRole('button', { name: /abandon game/i }))
    await user.click(within(screen.getByRole('dialog', { name: /abandon this game/i })).getByRole('button', { name: /^abandon game$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong on the server/i)
    expect(screen.getByRole('dialog', { name: /abandon this game/i })).toBeInTheDocument()
  })
})

describe('Recovery screen', () => {
  const exhausted = makeGame({ remainingLives: 0, livesLost: 2, recoveryRequired: true, status: 'RECOVERY_REQUIRED' })

  function renderRecovery(overrides: Partial<GameApi> = {}) {
    return renderGame(
      {
        resumeGame: vi.fn(() => Promise.resolve(exhausted)),
        getRecoveryPuzzle: vi.fn(() => Promise.resolve(makePuzzle())),
        ...overrides,
      },
      '/recovery',
    )
  }

  it('loads the recovery puzzle with a countdown and the player can answer by keyboard', async () => {
    const user = userEvent.setup()
    const submitRecoveryAnswer = vi.fn(() =>
      Promise.resolve({ correct: true, remainingLives: 1, recoveryRequired: false }),
    )
    const api = renderRecovery({
      submitRecoveryAnswer,
      resumeGame: vi
        .fn()
        .mockResolvedValueOnce(exhausted)
        .mockResolvedValue(makeGame({ remainingLives: 1, livesLost: 2 })),
    })

    expect(await screen.findByRole('img', { name: /recovery puzzle picture/i })).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent(/\d+s/)
    await user.type(screen.getByLabelText('Your answer'), '7{Enter}')

    expect(submitRecoveryAnswer).toHaveBeenCalledWith({ challengeToken: 'recovery-1', answer: 7 })
    expect(await screen.findByRole('heading', { name: /back in the game/i })).toBeInTheDocument()
    expect(screen.getByText(/you have 1 life again/i)).toBeInTheDocument()
    expect(api.resumeGame).toHaveBeenCalledTimes(2) // initial restore + post-recovery synchronisation
  })

  it('after solving, Continue returns to the game and loads a fresh round', async () => {
    const user = userEvent.setup()
    renderRecovery({
      submitRecoveryAnswer: vi.fn(() => Promise.resolve({ correct: true, remainingLives: 1, recoveryRequired: false })),
      resumeGame: vi
        .fn()
        .mockResolvedValueOnce(exhausted)
        .mockResolvedValue(makeGame({ remainingLives: 1, livesLost: 2 })),
    })

    await user.type(await screen.findByLabelText('Your answer'), '7{Enter}')
    await user.click(await screen.findByRole('button', { name: /continue playing/i }))

    expect(await screen.findByLabelText('Your answer')).toBeInTheDocument()
    expect(screen.getByText('How many fish are there?')).toBeInTheDocument()
  })

  it('a wrong answer gives friendly feedback and a NEW puzzle (new token)', async () => {
    const user = userEvent.setup()
    const getRecoveryPuzzle = vi
      .fn()
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-1' }))
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-2' }))
    const submitRecoveryAnswer = vi.fn(() =>
      Promise.resolve({ correct: false, remainingLives: 0, recoveryRequired: true }),
    )
    renderRecovery({ getRecoveryPuzzle, submitRecoveryAnswer })

    await user.type(await screen.findByLabelText('Your answer'), '1{Enter}')

    expect(await screen.findByText(/not quite - here is a fresh puzzle/i)).toBeInTheDocument()
    await waitFor(() => expect(getRecoveryPuzzle).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('heading', { name: /out of lives/i })).toBeInTheDocument() // still on the recovery screen

    await user.type(await screen.findByLabelText('Your answer'), '2{Enter}')
    expect(submitRecoveryAnswer).toHaveBeenLastCalledWith({ challengeToken: 'recovery-2', answer: 2 })
  })

  it('Restart level starts a fresh attempt and returns to the game', async () => {
    const user = userEvent.setup()
    const restartLevel = vi.fn(() => Promise.resolve(makeGame({ remainingLives: 1, livesLost: 0 })))
    renderRecovery({ restartLevel })

    await screen.findByLabelText('Your answer')
    await user.click(screen.getByRole('button', { name: /restart level/i }))

    expect(restartLevel).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('How many fish are there?')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '1 life remaining' })).toBeInTheDocument()
  })

  it('shows an error with a retry when the recovery puzzle cannot be loaded', async () => {
    const user = userEvent.setup()
    const getRecoveryPuzzle = vi
      .fn()
      .mockRejectedValueOnce(httpError(502))
      .mockResolvedValue(makePuzzle())
    renderRecovery({ getRecoveryPuzzle })

    expect(await screen.findByRole('alert')).toHaveTextContent(/puzzle service is unavailable/i)
    await user.click(screen.getByRole('button', { name: /get a new puzzle/i }))

    expect(await screen.findByRole('img', { name: /recovery puzzle picture/i })).toBeInTheDocument()
  })

  it('a game that does not need recovery is sent back to the game screen', async () => {
    renderRecovery({ resumeGame: vi.fn(() => Promise.resolve(makeGame())) })
    expect(await screen.findByLabelText('Your answer')).toBeInTheDocument()
    expect(screen.queryByText(/out of lives/i)).not.toBeInTheDocument()
  })
})

describe('Dashboard resume card', () => {
  function renderDashboard(resumeGame: GameApi['resumeGame']) {
    const api = makeFakeApi({ resumeGame })
    renderApp(
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/game" element={<h1>Game page</h1>} />
      </Routes>,
      { route: '/dashboard', api },
    )
  }

  it('offers Resume Game (and Abandon) when the server has an active game', async () => {
    const user = userEvent.setup()
    renderDashboard(vi.fn(() => Promise.resolve(makeGame({ currentLevel: 4, totalRounds: 4, currentRound: 2 }))))

    expect(await screen.findByText('Game in progress')).toBeInTheDocument()
    expect(screen.getByText(/EASY · Level 4/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /resume game/i }))
    expect(await screen.findByRole('heading', { name: 'Game page' })).toBeInTheDocument()
  })

  it('shows no resume card when there is no game (404 is not an error)', async () => {
    renderDashboard(vi.fn(() => Promise.reject(httpError(404, 'No active game'))))

    expect(await screen.findByRole('link', { name: /play game/i })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/checking for a game/i)).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /resume game/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
