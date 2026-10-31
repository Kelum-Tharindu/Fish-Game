import { describe, expect, it, vi } from 'vitest'
import type { GameApi } from '../api/gameApi'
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
} from '../testUtils'
import type { GameEvent } from './gameEvents'
import { createGameActions } from './useGameController'

/** Builds the controller actions with a recorded event log. */
function setup(overrides: Partial<GameApi> = {}) {
  const api = makeFakeApi(overrides)
  const events: GameEvent[] = []
  const actions = createGameActions({
    api,
    notify: (event) => events.push(event),
    timeoutPollMs: 1,
    timeoutPollAttempts: 3,
  })
  const types = () => events.map((event) => event.type)
  return { api, actions, events, types }
}

describe('game controller - answering', () => {
  async function ready(overrides: Partial<GameApi> = {}) {
    const ctx = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.resolve(makeRound())),
      ...overrides,
    })
    await ctx.actions.startGame('EASY')
    await ctx.actions.loadRound()
    expect(ctx.actions.getState().phase).toBe('ready')
    return ctx
  }

  it('loads a round: ROUND_LOADING then ROUND_LOADED', async () => {
    const { types, actions } = await ready()
    expect(types()).toEqual(['GAME_STARTED', 'ROUND_LOADING', 'ROUND_LOADED'])
    expect(actions.getState().round?.challengeToken).toBe('token-1')
  })

  it('submits the exact challenge token and answer, and applies the server verdict', async () => {
    const { actions, api, types } = await ready({
      submitAnswer: vi.fn(() => Promise.resolve(makeAnswer({ pointsAwarded: 99.5 }))),
    })

    await actions.submitAnswer(4)

    expect(api.submitAnswer).toHaveBeenCalledTimes(1)
    expect(api.submitAnswer).toHaveBeenCalledWith({ challengeToken: 'token-1', answer: 4 })
    expect(types().slice(-2)).toEqual(['ANSWER_SUBMITTING', 'ANSWER_SUBMITTED'])
    const state = actions.getState()
    expect(state.phase).toBe('feedback')
    expect(state.feedback).toEqual({ kind: 'correct', pointsAwarded: 99.5 })
  })

  it('enters the submitting phase BEFORE the server answers, and not before', async () => {
    const pending = deferred<ReturnType<typeof makeAnswer>>()
    const { actions } = await ready({ submitAnswer: vi.fn(() => pending.promise) })

    const call = actions.submitAnswer(4)
    expect(actions.getState().phase).toBe('submitting')

    pending.resolve(makeAnswer())
    await call
    expect(actions.getState().phase).toBe('feedback')
  })

  it('prevents duplicate submissions of the same challenge token', async () => {
    const pending = deferred<ReturnType<typeof makeAnswer>>()
    const { actions, api } = await ready({ submitAnswer: vi.fn(() => pending.promise) })

    const first = actions.submitAnswer(4)
    const second = actions.submitAnswer(4) // e.g. a double click / double Enter
    await second
    pending.resolve(makeAnswer())
    await first

    expect(api.submitAnswer).toHaveBeenCalledTimes(1)
  })

  it('ignores non-integer answers', async () => {
    const { actions, api } = await ready({ submitAnswer: vi.fn() })
    await actions.submitAnswer(Number.NaN)
    await actions.submitAnswer(1.5)
    expect(api.submitAnswer).not.toHaveBeenCalled()
    expect(actions.getState().phase).toBe('ready')
  })

  it('wrong answer: LIFE_LOST carries the SERVER lives and the UI follows', async () => {
    const { actions, types } = await ready({
      submitAnswer: vi.fn(() =>
        Promise.resolve(
          makeAnswer({
            correct: false,
            pointsAwarded: 0,
            state: makeGame({ remainingLives: 1, livesLost: 2 }), // server says 1 (we had 3)
          }),
        ),
      ),
    })

    await actions.submitAnswer(7)

    expect(types()).toContain('LIFE_LOST')
    expect(actions.getState().game?.remainingLives).toBe(1)
    expect(actions.getState().feedback?.kind).toBe('incorrect')
  })

  it('completed level: LEVEL_COMPLETED opens the result flow', async () => {
    const { actions } = await ready({
      submitAnswer: vi.fn(() =>
        Promise.resolve(
          makeAnswer({
            pointsAwarded: 150.5,
            state: makeGame({ currentLevel: 3, totalRounds: 3, currentRound: 1 }),
            completedLevel: { level: 2, score: 301, nextLevel: 3 },
          }),
        ),
      ),
    })

    await actions.submitAnswer(4)

    expect(actions.getState().phase).toBe('levelComplete')
    expect(actions.getState().completedLevel).toEqual({ level: 2, score: 301, nextLevel: 3 })
  })

  it('out of lives: RECOVERY_REQUIRED switches the flow to recovery', async () => {
    const { actions, types } = await ready({
      submitAnswer: vi.fn(() =>
        Promise.resolve(
          makeAnswer({
            correct: false,
            pointsAwarded: 0,
            state: makeGame({ remainingLives: 0, livesLost: 3, recoveryRequired: true, status: 'RECOVERY_REQUIRED' }),
          }),
        ),
      ),
    })

    await actions.submitAnswer(7)

    expect(types().slice(-3)).toEqual(['ANSWER_SUBMITTED', 'LIFE_LOST', 'RECOVERY_REQUIRED'])
    expect(actions.getState().phase).toBe('recovery')
  })

  it('Continue after feedback loads the next round with a new token', async () => {
    const getRound = vi
      .fn()
      .mockResolvedValueOnce(makeRound())
      .mockResolvedValueOnce(makeRound({ challengeToken: 'token-2' }))
    const { actions } = await ready({
      getRound,
      submitAnswer: vi.fn(() => Promise.resolve(makeAnswer())),
    })

    await actions.submitAnswer(4)
    await actions.continueGame()

    expect(actions.getState().phase).toBe('ready')
    expect(actions.getState().round?.challengeToken).toBe('token-2')
  })
})

describe('game controller - failures', () => {
  it('a rejected round request produces an error state with the message', async () => {
    const { actions } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.reject(httpError(502, 'Fish puzzle service unavailable'))),
    })
    await actions.startGame('EASY')
    await actions.loadRound()

    const state = actions.getState()
    expect(state.phase).toBe('error')
    expect(state.error).toMatch(/puzzle service is unavailable/i)
  })

  it('retry after an error re-syncs through /game/resume and reloads the round', async () => {
    const getRound = vi
      .fn()
      .mockRejectedValueOnce(httpError(502, 'Fish puzzle service unavailable'))
      .mockResolvedValueOnce(makeRound())
    const { actions, api } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound,
      resumeGame: vi.fn(() => Promise.resolve(makeGame())),
    })
    await actions.startGame('EASY')
    await actions.loadRound()
    expect(actions.getState().phase).toBe('error')

    await actions.retry()

    expect(api.resumeGame).toHaveBeenCalledTimes(1)
    expect(actions.getState().phase).toBe('ready')
  })

  it('a network failure on submit is settled via /game/resume and never auto-resubmitted', async () => {
    const game = makeGame({ deadlineAt: FUTURE_DEADLINE })
    const { actions, api } = setup({
      startGame: vi.fn(() => Promise.resolve(game)),
      getRound: vi.fn(() => Promise.resolve(makeRound())),
      submitAnswer: vi.fn(() => Promise.reject(networkError())),
      resumeGame: vi.fn(() => Promise.resolve(game)), // server never saw the answer
    })
    await actions.startGame('EASY')
    await actions.loadRound()

    await actions.submitAnswer(4)

    expect(api.submitAnswer).toHaveBeenCalledTimes(1)
    expect(api.resumeGame).toHaveBeenCalledTimes(1)
    const state = actions.getState()
    expect(state.phase).toBe('error')
    expect(state.error).toMatch(/not received/i)

    // After the player retries, the token is usable again because the server proved it unspent.
    await actions.retry()
    expect(actions.getState().phase).toBe('ready')
    await actions.submitAnswer(4)
    expect(api.submitAnswer).toHaveBeenCalledTimes(2)
  })

  it('a 409 on submit (expired round) is reconciled with /game/resume', async () => {
    const afterTimeout = makeGame({ remainingLives: 2, livesLost: 1, deadlineAt: null })
    const { actions, api } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.resolve(makeRound({ deadlineAt: '2000-01-01T00:00:00.000000Z' }))),
      submitAnswer: vi.fn(() => Promise.reject(httpError(409, 'Round expired; process timeout'))),
      resumeGame: vi.fn(() => Promise.resolve(afterTimeout)),
    })
    await actions.startGame('EASY')
    await actions.loadRound()

    await actions.submitAnswer(4)

    expect(api.resumeGame).toHaveBeenCalledTimes(1)
    const state = actions.getState()
    expect(state.phase).toBe('feedback')
    expect(state.feedback?.kind).toBe('timeout')
    expect(state.game?.remainingLives).toBe(2) // the server's number
  })
})

describe('game controller - timeouts', () => {
  const expired = '2000-01-01T00:00:00.000000Z'

  async function readyWith(overrides: Partial<GameApi>) {
    const ctx = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.resolve(makeRound({ deadlineAt: expired }))),
      ...overrides,
    })
    await ctx.actions.startGame('EASY')
    await ctx.actions.loadRound()
    return ctx
  }

  it('ROUND_TIMEOUT sends the exact server deadline once and applies the returned state', async () => {
    const { actions, api, types } = await readyWith({
      timeoutRound: vi.fn(() => Promise.resolve(makeGame({ remainingLives: 2, livesLost: 1 }))),
    })

    await Promise.all([actions.handleRoundTimeout(expired), actions.handleRoundTimeout(expired)])

    expect(api.timeoutRound).toHaveBeenCalledTimes(1)
    expect(api.timeoutRound).toHaveBeenCalledWith(expired)
    expect(types().filter((t) => t === 'ROUND_TIMEOUT')).toHaveLength(1)
    expect(actions.getState().phase).toBe('feedback')
    expect(actions.getState().game?.remainingLives).toBe(2)
  })

  it('a timeout for a deadline that is not on screen is ignored', async () => {
    const { actions, api } = await readyWith({ timeoutRound: vi.fn() })
    await actions.handleRoundTimeout('1999-01-01T00:00:00.000000Z')
    expect(api.timeoutRound).not.toHaveBeenCalled()
  })

  it('a timeout that exhausts lives leads to recovery', async () => {
    const { actions } = await readyWith({
      timeoutRound: vi.fn(() =>
        Promise.resolve(makeGame({ remainingLives: 0, livesLost: 3, recoveryRequired: true, status: 'RECOVERY_REQUIRED' })),
      ),
    })
    await actions.handleRoundTimeout(expired)
    expect(actions.getState().phase).toBe('recovery')
  })

  it('409 "not expired yet" (device clock ahead) polls /game/resume until the server moves on', async () => {
    const stillActive = makeGame({ deadlineAt: expired })
    const settled = makeGame({ remainingLives: 2, livesLost: 1, deadlineAt: null })
    const resumeGame = vi.fn().mockResolvedValueOnce(stillActive).mockResolvedValueOnce(settled)
    const { actions, api } = await readyWith({
      timeoutRound: vi.fn(() => Promise.reject(httpError(409, 'Round has not expired'))),
      resumeGame,
    })
    // The round snapshot's deadline equals the one on screen, as in the real flow.
    expect(actions.getState().game?.deadlineAt).toBe(expired)

    await actions.handleRoundTimeout(expired)

    expect(api.resumeGame).toHaveBeenCalledTimes(2)
    expect(actions.getState().phase).toBe('feedback')
    expect(actions.getState().feedback?.kind).toBe('timeout')
  })

  it('gives up with an error when the server never confirms expiry', async () => {
    const stillActive = makeGame({ deadlineAt: expired })
    const { actions, api } = await readyWith({
      timeoutRound: vi.fn(() => Promise.reject(httpError(409, 'Round has not expired'))),
      resumeGame: vi.fn(() => Promise.resolve(stillActive)),
    })
    await actions.handleRoundTimeout(expired)

    expect(api.resumeGame).toHaveBeenCalledTimes(3) // bounded by timeoutPollAttempts
    expect(actions.getState().phase).toBe('error')
  })
})

describe('game controller - stale asynchronous responses', () => {
  it('a slow round response cannot overwrite state set by a newer flow', async () => {
    const slowRound = deferred<ReturnType<typeof makeRound>>()
    const { actions } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => slowRound.promise),
      abandonGame: vi.fn(() => Promise.resolve()),
    })
    await actions.startGame('EASY')
    const loading = actions.loadRound()
    expect(actions.getState().phase).toBe('loading')

    await actions.abandonGame() // newer flow: back to a clean slate
    expect(actions.getState().phase).toBe('idle')

    slowRound.resolve(makeRound({ challengeToken: 'late-token' }))
    await loading

    expect(actions.getState().phase).toBe('idle')
    expect(actions.getState().round).toBeNull()
  })

  it('a late answer response from a superseded flow is dropped', async () => {
    const slowAnswer = deferred<ReturnType<typeof makeAnswer>>()
    const { actions } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.resolve(makeRound())),
      submitAnswer: vi.fn(() => slowAnswer.promise),
      abandonGame: vi.fn(() => Promise.resolve()),
    })
    await actions.startGame('EASY')
    await actions.loadRound()

    const submitting = actions.submitAnswer(4)
    await actions.abandonGame()
    slowAnswer.resolve(makeAnswer())
    await submitting

    expect(actions.getState().phase).toBe('idle')
    expect(actions.getState().feedback).toBeNull()
  })

  it('concurrent round loads are collapsed into one request', async () => {
    const { actions, api } = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      getRound: vi.fn(() => Promise.resolve(makeRound())),
    })
    await actions.startGame('EASY')
    await Promise.all([actions.loadRound(), actions.loadRound()]) // React Strict Mode effect, double click...
    expect(api.getRound).toHaveBeenCalledTimes(1)
  })
})

describe('game controller - lifecycle', () => {
  it('resumeGame resolves to null and resets state when there is no active game (404)', async () => {
    const { actions } = setup({ resumeGame: vi.fn(() => Promise.reject(httpError(404, 'No active game'))) })
    await expect(actions.resumeGame()).resolves.toBeNull()
    expect(actions.getState().phase).toBe('idle')
  })

  it('resumeGame({quiet}) rethrows other failures instead of polluting game state', async () => {
    const { actions } = setup({ resumeGame: vi.fn(() => Promise.reject(networkError())) })
    await expect(actions.resumeGame({ quiet: true })).rejects.toMatchObject({ kind: 'network' })
    expect(actions.getState().phase).toBe('idle')
  })

  it('startGame surfaces a 409 conflict to the caller and leaves state untouched', async () => {
    const { actions } = setup({
      startGame: vi.fn(() => Promise.reject(httpError(409, 'An active game already exists'))),
    })
    await expect(actions.startGame('HARD')).rejects.toMatchObject({ status: 409 })
    expect(actions.getState().phase).toBe('idle')
  })

  it('abandonGame calls the API and clears the game; failures are thrown to the dialog', async () => {
    const ok = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      abandonGame: vi.fn(() => Promise.resolve()),
    })
    await ok.actions.startGame('EASY')
    await ok.actions.abandonGame()
    expect(ok.api.abandonGame).toHaveBeenCalledTimes(1)
    expect(ok.actions.getState().game).toBeNull()

    const bad = setup({
      startGame: vi.fn(() => Promise.resolve(makeGame())),
      abandonGame: vi.fn(() => Promise.reject(httpError(500))),
    })
    await bad.actions.startGame('EASY')
    await expect(bad.actions.abandonGame()).rejects.toMatchObject({ status: 500 })
    expect(bad.actions.getState().game).not.toBeNull() // not abandoned: nothing was confirmed
  })
})

describe('game controller - recovery', () => {
  const needsRecovery = makeGame({ remainingLives: 0, livesLost: 2, recoveryRequired: true, status: 'RECOVERY_REQUIRED' })

  async function inRecovery(overrides: Partial<GameApi>) {
    const ctx = setup({
      resumeGame: vi.fn(() => Promise.resolve(needsRecovery)),
      ...overrides,
    })
    await ctx.actions.resumeGame()
    expect(ctx.actions.getState().phase).toBe('recovery')
    return ctx
  }

  it('loads a puzzle and solves it, then synchronises game state', async () => {
    const synced = makeGame({ remainingLives: 1, livesLost: 2 })
    const resumeGame = vi.fn().mockResolvedValueOnce(needsRecovery).mockResolvedValueOnce(synced)
    const { actions, api, types } = await inRecovery({
      resumeGame,
      getRecoveryPuzzle: vi.fn(() => Promise.resolve(makePuzzle())),
      submitRecoveryAnswer: vi.fn(() =>
        Promise.resolve({ correct: true, remainingLives: 1, recoveryRequired: false }),
      ),
    })

    await actions.loadRecoveryPuzzle()
    await actions.submitRecoveryAnswer(7)

    expect(api.submitRecoveryAnswer).toHaveBeenCalledWith({ challengeToken: 'recovery-1', answer: 7 })
    expect(types()).toContain('GAME_SYNCED')
    expect(actions.getState().recovery.status).toBe('solved')
    expect(actions.getState().game?.remainingLives).toBe(1)

    actions.completeRecovery()
    expect(actions.getState().phase).toBe('loading')
  })

  it('a wrong recovery answer fetches a brand-new puzzle and never reuses the token', async () => {
    const getRecoveryPuzzle = vi
      .fn()
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-1' }))
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-2' }))
    const { actions, api } = await inRecovery({
      getRecoveryPuzzle,
      submitRecoveryAnswer: vi.fn(() =>
        Promise.resolve({ correct: false, remainingLives: 0, recoveryRequired: true }),
      ),
    })

    await actions.loadRecoveryPuzzle()
    await actions.submitRecoveryAnswer(1)

    expect(api.getRecoveryPuzzle).toHaveBeenCalledTimes(2)
    const state = actions.getState()
    expect(state.recovery.status).toBe('ready')
    expect(state.recovery.puzzle?.challengeToken).toBe('recovery-2')
    expect(state.recovery.lastResult?.correct).toBe(false)
  })

  it('an expired recovery puzzle is replaced by fetching a new one', async () => {
    const getRecoveryPuzzle = vi
      .fn()
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-1' }))
      .mockResolvedValueOnce(makePuzzle({ challengeToken: 'recovery-2' }))
    const { actions } = await inRecovery({ getRecoveryPuzzle })

    await actions.loadRecoveryPuzzle()
    await actions.expireRecoveryPuzzle()

    expect(actions.getState().recovery.puzzle?.challengeToken).toBe('recovery-2')
  })

  it('restartLevel applies the new level attempt returned by the server', async () => {
    const restarted = makeGame({ currentLevel: 2, remainingLives: 1, livesLost: 0 })
    const { actions, api } = await inRecovery({ restartLevel: vi.fn(() => Promise.resolve(restarted)) })

    await actions.restartLevel()

    expect(api.restartLevel).toHaveBeenCalledTimes(1)
    expect(actions.getState().phase).toBe('loading')
    expect(actions.getState().game?.remainingLives).toBe(1)
  })

  it('a failed puzzle request keeps the player on the recovery screen with an error', async () => {
    const { actions } = await inRecovery({
      getRecoveryPuzzle: vi.fn(() => Promise.reject(httpError(502))),
    })
    await actions.loadRecoveryPuzzle()
    expect(actions.getState().phase).toBe('recovery')
    expect(actions.getState().recovery.status).toBe('failed')
  })
})

