/**
 * EVENT-DRIVEN GAME ARCHITECTURE - event handlers and side effects.
 *
 * This is the only place where a player/timer event turns into a REST call:
 *
 *   UI handler (click, Enter, timer expiry)
 *     -> action below, e.g. submitAnswer(4)
 *     -> dispatch(ANSWER_SUBMITTING)            reducer disables the form
 *     -> api.submitAnswer(...)                  REST side effect
 *     -> dispatch(...eventsForAnswer(response)) reducer applies the verdict
 *
 * The reducer stays pure; the API modules stay free of UI state; React
 * components only call actions and render state. Each can change on its own.
 *
 * Rules enforced here:
 *  - success events are dispatched only after the server has answered;
 *  - one-use challenge tokens are never submitted twice;
 *  - when an outcome is uncertain (409 / network error) we ask the server
 *    (GET /game/resume) instead of guessing or blindly retrying;
 *  - results of superseded requests are dropped ("latest flow wins").
 */
import { useMemo, useReducer } from 'react'
import * as defaultApi from '../api/gameApi'
import type { GameApi } from '../api/gameApi'
import { toApiError, type ApiError } from '../api/axios'
import type { Difficulty, GameState } from '../types'
import { parseInstant } from './deadline'
import {
  eventsForAnswer,
  eventsForReconciliation,
  eventsForTimeout,
  type GameEvent,
} from './gameEvents'
import { gameReducer, initialGameState, type GameUiState } from './gameReducer'

export interface ControllerOptions {
  /** Delay between /game/resume polls while the server has not yet expired a round. */
  timeoutPollMs?: number
  /** How many times to poll before reporting a clock mismatch. */
  timeoutPollAttempts?: number
}

/** Bounded recovery from "round timed out while loading" conflicts. */
const MAX_ROUND_SYNCS = 2

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface Runtime {
  api: GameApi
  /** Receives every event after it has been applied to the internal mirror. */
  notify: (event: GameEvent) => void
  timeoutPollMs: number
  timeoutPollAttempts: number
}

/**
 * Builds the action handlers. They are plain functions, so the whole event
 * flow can be unit-tested without React.
 *
 * The actions keep a synchronous mirror of the reducer state. React state only
 * changes on the next render, but guards such as "is the form still 'ready'?"
 * must immediately see the effect of an event dispatched a moment ago.
 */
export function createGameActions({ api, notify, timeoutPollMs, timeoutPollAttempts }: Runtime) {
  let current: GameUiState = initialGameState
  const getState = () => current
  function dispatch(event: GameEvent): void {
    current = gameReducer(current, event)
    notify(event)
  }

  let epoch = 0
  const spentTokens = new Set<string>()
  const inFlight = new Map<string, Promise<unknown>>()

  /** Starts a new flow; the returned check is false once a newer flow began. */
  function beginFlow(): () => boolean {
    const id = ++epoch
    return () => id === epoch
  }

  /** Collapses concurrent identical requests (React Strict Mode, double clicks). */
  function once<T>(key: string, start: () => Promise<T>): Promise<T> {
    const running = inFlight.get(key)
    if (running) return running as Promise<T>
    const promise = start().finally(() => inFlight.delete(key))
    inFlight.set(key, promise)
    return promise
  }

  function fail(message: string): void {
    dispatch({ type: 'GAME_ERROR', payload: message })
  }

  /**
   * Re-reads the authoritative state with GET /game/resume (the server also
   * applies an expired round timeout there) and turns it into events.
   * Returns false when the sync itself failed - the error is already in state.
   */
  async function settleFromServer(
    isCurrent: () => boolean,
    cause: 'timeout' | 'unknown',
  ): Promise<boolean> {
    try {
      const next = await api.resumeGame()
      if (!isCurrent()) return false
      eventsForReconciliation(getState().game, next, cause).forEach(dispatch)
      return true
    } catch (error) {
      if (!isCurrent()) return false
      const failure = toApiError(error)
      fail(failure.status === 404 ? 'There is no active game any more.' : failure.message)
      return false
    }
  }

  /* ------------------------------------------------------------ rounds */

  async function fetchRound(isCurrent: () => boolean, syncsLeft: number): Promise<void> {
    dispatch({ type: 'ROUND_LOADING' })
    try {
      const round = await api.getRound()
      if (!isCurrent()) return
      dispatch({ type: 'ROUND_LOADED', payload: round })
    } catch (error) {
      if (!isCurrent()) return
      const failure = toApiError(error)
      if (failure.status === 409 && syncsLeft > 0) {
        // e.g. "Round timed out; retrieve the updated game state" or recovery
        // became required: let the server tell us where we really are.
        if (await settleFromServer(isCurrent, 'unknown') && getState().phase === 'loading') {
          await fetchRound(isCurrent, syncsLeft - 1)
        }
        return
      }
      fail(
        failure.status === 404
          ? 'There is no active game. Start a new one from the dashboard.'
          : failure.message,
      )
    }
  }

  /** GET /game/round. Safe to repeat: the server re-issues the same live challenge. */
  function loadRound(): Promise<void> {
    return once('round', () => fetchRound(beginFlow(), MAX_ROUND_SYNCS))
  }

  /** Player pressed "Continue" on the feedback / level-complete screen. */
  function continueGame(): Promise<void> {
    const { phase } = getState()
    if (phase !== 'feedback' && phase !== 'levelComplete') return Promise.resolve()
    return loadRound()
  }

  /* ----------------------------------------------------------- answers */

  async function submitAnswer(answer: number): Promise<void> {
    const state = getState()
    if (state.phase !== 'ready' || !state.round || !Number.isSafeInteger(answer)) return

    const { challengeToken } = state.round
    // Duplicate-submission guard #2 (guard #1 is the 'ready' -> 'submitting'
    // transition): a token is never sent twice unless the server proves the
    // first attempt never arrived.
    if (spentTokens.has(challengeToken)) return
    spentTokens.add(challengeToken)

    const before = state.game
    const roundDeadline = state.round.deadlineAt
    const isCurrent = beginFlow()
    dispatch({ type: 'ANSWER_SUBMITTING' })

    try {
      const response = await api.submitAnswer({ challengeToken, answer })
      if (!isCurrent()) return
      eventsForAnswer(response).forEach(dispatch)
    } catch (error) {
      if (!isCurrent()) return
      const failure = toApiError(error)

      if (failure.status === 400) {
        spentTokens.delete(challengeToken) // rejected before the token was consumed
        fail(failure.message)
        return
      }

      // 409 (expired / consumed / changed) or no response at all: the outcome
      // is uncertain. Ask the server what happened; never resubmit blindly.
      await settleUncertainAnswer({ before, roundDeadline, challengeToken, failure, isCurrent })
    }
  }

  async function settleUncertainAnswer(context: {
    before: GameState | null
    roundDeadline: string
    challengeToken: string
    failure: ApiError
    isCurrent: () => boolean
  }): Promise<void> {
    const { before, roundDeadline, challengeToken, failure, isCurrent } = context
    try {
      const next = await api.resumeGame()
      if (!isCurrent()) return

      const neverArrived =
        before !== null &&
        next.difficulty === before.difficulty &&
        next.currentLevel === before.currentLevel &&
        next.currentRound === before.currentRound &&
        next.livesLost === before.livesLost &&
        next.deadlineAt === roundDeadline
      if (neverArrived) {
        // The server never processed the answer, so the token is still live.
        spentTokens.delete(challengeToken)
        fail(
          failure.isOutcomeUncertain
            ? 'We could not reach the server, so your answer was not received. Retry to continue this round.'
            : failure.message,
        )
        return
      }

      // A 409 at (or after) the deadline means the round expired under us.
      const expired = failure.status === 409 && Date.now() + 1000 >= parseInstant(roundDeadline)
      eventsForReconciliation(before, next, expired ? 'timeout' : 'unknown').forEach(dispatch)
    } catch (syncError) {
      if (isCurrent()) fail(toApiError(syncError).message)
      return
    }
    if (getState().phase === 'loading') await loadRound()
  }

  /**
   * The countdown reached the server deadline. Called by GameTimer, at most
   * once per deadline (the reducer and this guard both enforce that).
   */
  async function handleRoundTimeout(deadlineAt: string): Promise<void> {
    const state = getState()
    if (state.phase !== 'ready' || state.round?.deadlineAt !== deadlineAt) return

    const isCurrent = beginFlow()
    dispatch({ type: 'ROUND_TIMEOUT', payload: { deadlineAt } })

    try {
      const next = await api.timeoutRound(deadlineAt)
      if (!isCurrent()) return
      eventsForTimeout(next).forEach(dispatch)
    } catch (error) {
      if (!isCurrent()) return
      const failure = toApiError(error)
      if (failure.status !== 409 && !failure.isOutcomeUncertain) {
        fail(failure.message)
        return
      }

      // 409 "Round has not expired" usually means this device's clock runs a
      // little ahead of the server's; 409 "no longer active" means another
      // request already settled the round. Poll /game/resume (which applies the
      // timeout itself once the server deadline passes) a bounded number of times.
      const before = getState().game
      for (let attempt = 0; attempt < timeoutPollAttempts; attempt++) {
        try {
          const next = await api.resumeGame()
          if (!isCurrent()) return
          if (next.deadlineAt !== deadlineAt) {
            eventsForReconciliation(before, next, 'timeout').forEach(dispatch)
            if (getState().phase === 'loading') await loadRound()
            return
          }
        } catch (syncError) {
          if (!isCurrent()) return
          fail(toApiError(syncError).message)
          return
        }
        await wait(timeoutPollMs)
        if (!isCurrent()) return
      }
      fail('The server has not confirmed that this round expired. Check that your device clock is correct, then retry.')
    }
  }

  /* --------------------------------------------------------- lifecycle */

  /** POST /game/start. Throws ApiError so the calling page can show conflicts. */
  async function startGame(difficulty: Difficulty, level?: number): Promise<void> {
    const isCurrent = beginFlow()
    const game = await api.startGame(difficulty, level)
    if (!isCurrent()) return
    dispatch({ type: 'GAME_STARTED', payload: game })
  }

  /**
   * GET /game/resume. Resolves to the game state, or null when there is no
   * active game (404). With `quiet`, failures are thrown instead of being put
   * into game state - for pages that only want to know whether a game exists.
   */
  function resumeGame(options: { quiet?: boolean } = {}): Promise<GameState | null> {
    return once('resume', async () => {
      const isCurrent = beginFlow()
      try {
        const game = await api.resumeGame()
        if (!isCurrent()) return null
        dispatch({ type: 'GAME_RESUMED', payload: game })
        return game
      } catch (error) {
        const failure = toApiError(error)
        if (!isCurrent()) return null
        if (failure.status === 404) {
          dispatch({ type: 'GAME_ABANDONED' }) // no active game: back to a clean slate
          return null
        }
        if (options.quiet) throw failure
        fail(failure.message)
        return null
      }
    })
  }

  /** "Try again" after an error. Safe: it re-syncs, it never resubmits a token. */
  function retry(): Promise<void> {
    if (getState().phase !== 'error') return Promise.resolve()
    return once('retry', async () => {
      const isCurrent = beginFlow()
      const settled = await settleFromServer(isCurrent, 'unknown')
      if (settled && isCurrent() && getState().phase === 'loading') await loadRound()
    })
  }

  /** POST /game/abandon. Throws ApiError so the confirm dialog can show failures. */
  async function abandonGame(): Promise<void> {
    const isCurrent = beginFlow()
    try {
      await api.abandonGame()
    } catch (error) {
      const failure = toApiError(error)
      if (failure.status !== 404) throw failure // 404 = already gone, which is the goal
    }
    if (isCurrent()) dispatch({ type: 'GAME_ABANDONED' })
  }

  /* ---------------------------------------------------------- recovery */

  /** GET /recovery/puzzle. Each call yields a NEW challenge once the old one is spent. */
  function loadRecoveryPuzzle(): Promise<void> {
    return once('recovery-puzzle', async () => {
      if (getState().phase !== 'recovery') return
      const isCurrent = beginFlow()
      dispatch({ type: 'RECOVERY_PUZZLE_LOADING' })
      try {
        const puzzle = await api.getRecoveryPuzzle()
        if (!isCurrent()) return
        dispatch({ type: 'RECOVERY_PUZZLE_LOADED', payload: puzzle })
      } catch (error) {
        if (!isCurrent()) return
        const failure = toApiError(error)
        if (failure.status === 409) {
          // "Recovery is not needed": our view is stale - resynchronise.
          await settleFromServer(isCurrent, 'unknown')
          return
        }
        dispatch({ type: 'RECOVERY_ERROR', payload: failure.message })
      }
    })
  }

  async function submitRecoveryAnswer(answer: number): Promise<void> {
    const state = getState()
    const puzzle = state.recovery.puzzle
    if (
      state.phase !== 'recovery' ||
      state.recovery.status !== 'ready' ||
      !puzzle ||
      !Number.isSafeInteger(answer)
    ) {
      return
    }
    if (spentTokens.has(puzzle.challengeToken)) return
    spentTokens.add(puzzle.challengeToken) // spent whether the answer is right or wrong

    const isCurrent = beginFlow()
    dispatch({ type: 'RECOVERY_ANSWER_SUBMITTING' })

    try {
      const result = await api.submitRecoveryAnswer({ challengeToken: puzzle.challengeToken, answer })
      if (!isCurrent()) return
      dispatch({ type: 'RECOVERY_ANSWERED', payload: result })

      if (result.correct) {
        // Synchronise the full snapshot. Best effort: RECOVERY_ANSWERED already
        // applied the lives the server reported.
        try {
          const game = await api.resumeGame()
          if (isCurrent()) dispatch({ type: 'GAME_SYNCED', payload: game })
        } catch {
          /* the recovery verdict above is already authoritative */
        }
      } else {
        await loadRecoveryPuzzle() // wrong answer: a fresh puzzle, a fresh token
      }
    } catch (error) {
      if (!isCurrent()) return
      dispatch({ type: 'RECOVERY_ERROR', payload: toApiError(error).message })
    }
  }

  /** The recovery countdown ended: the old challenge is dead, fetch a new one. */
  function expireRecoveryPuzzle(): Promise<void> {
    const { phase, recovery } = getState()
    if (phase !== 'recovery' || recovery.status !== 'ready') return Promise.resolve()
    return loadRecoveryPuzzle()
  }

  /** Player acknowledged the recovery success screen. */
  function completeRecovery(): void {
    dispatch({ type: 'RECOVERY_COMPLETED' })
  }

  /** POST /game/restart (only valid while recovery is required). */
  async function restartLevel(): Promise<void> {
    const isCurrent = beginFlow()
    try {
      const game = await api.restartLevel()
      if (!isCurrent()) return
      dispatch({ type: 'LEVEL_RESTARTED', payload: game })
    } catch (error) {
      if (!isCurrent()) return
      dispatch({ type: 'RECOVERY_ERROR', payload: toApiError(error).message })
    }
  }

  return {
    getState,
    startGame,
    resumeGame,
    loadRound,
    continueGame,
    submitAnswer,
    handleRoundTimeout,
    retry,
    abandonGame,
    loadRecoveryPuzzle,
    submitRecoveryAnswer,
    expireRecoveryPuzzle,
    completeRecovery,
    restartLevel,
  }
}

export type GameActions = ReturnType<typeof createGameActions>
export type GameController = GameActions & { state: GameUiState }

/** Binds the reducer and the action handlers to a React component. */
export function useGameController(
  api: GameApi = defaultApi,
  { timeoutPollMs = 500, timeoutPollAttempts = 6 }: ControllerOptions = {},
): GameController {
  const [state, rawDispatch] = useReducer(gameReducer, initialGameState)

  const actions = useMemo(
    () => createGameActions({ api, notify: rawDispatch, timeoutPollMs, timeoutPollAttempts }),
    [api, timeoutPollMs, timeoutPollAttempts],
  )

  return { ...actions, state }
}
