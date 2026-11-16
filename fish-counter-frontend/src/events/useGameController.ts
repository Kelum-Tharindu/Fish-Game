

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

  timeoutPollMs?: number

  timeoutPollAttempts?: number
}

const MAX_ROUND_SYNCS = 2

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface Runtime {
  api: GameApi

  notify: (event: GameEvent) => void
  timeoutPollMs: number
  timeoutPollAttempts: number
}

export function createGameActions({ api, notify, timeoutPollMs, timeoutPollAttempts }: Runtime) {
  let current: GameUiState = initialGameState
  const getState = () => current
  // Send each game event to the reducer and update the screen.
  function dispatch(event: GameEvent): void {
    current = gameReducer(current, event)
    notify(event)
  }

  let epoch = 0
  const spentTokens = new Set<string>()
  const inFlight = new Map<string, Promise<unknown>>()

  function beginFlow(): () => boolean {
    const id = ++epoch
    return () => id === epoch
  }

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

  function loadRound(): Promise<void> {
    return once('round', () => fetchRound(beginFlow(), MAX_ROUND_SYNCS))
  }

  function continueGame(): Promise<void> {
    const { phase } = getState()
    if (phase !== 'feedback' && phase !== 'levelComplete') return Promise.resolve()
    return loadRound()
  }

  // The player's answer starts an event-driven flow.
  async function submitAnswer(answer: number): Promise<void> {
    const state = getState()
    if (state.phase !== 'ready' || !state.round || !Number.isSafeInteger(answer)) return

    const { challengeToken } = state.round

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
        spentTokens.delete(challengeToken)                                          
        fail(failure.message)
        return
      }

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

        spentTokens.delete(challengeToken)
        fail(
          failure.isOutcomeUncertain
            ? 'We could not reach the server, so your answer was not received. Retry to continue this round.'
            : failure.message,
        )
        return
      }

      const expired = failure.status === 409 && Date.now() + 1000 >= parseInstant(roundDeadline)
      eventsForReconciliation(before, next, expired ? 'timeout' : 'unknown').forEach(dispatch)
    } catch (syncError) {
      if (isCurrent()) fail(toApiError(syncError).message)
      return
    }
    if (getState().phase === 'loading') await loadRound()
  }

  // The timer triggers a timeout event when the round ends.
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

  async function startGame(difficulty: Difficulty, level?: number): Promise<void> {
    const isCurrent = beginFlow()
    const game = await api.startGame(difficulty, level)
    if (!isCurrent()) return
    dispatch({ type: 'GAME_STARTED', payload: game })
  }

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
          dispatch({ type: 'GAME_ABANDONED' })                                         
          return null
        }
        if (options.quiet) throw failure
        fail(failure.message)
        return null
      }
    })
  }

  function retry(): Promise<void> {
    if (getState().phase !== 'error') return Promise.resolve()
    return once('retry', async () => {
      const isCurrent = beginFlow()
      const settled = await settleFromServer(isCurrent, 'unknown')
      if (settled && isCurrent() && getState().phase === 'loading') await loadRound()
    })
  }

  async function abandonGame(): Promise<void> {
    const isCurrent = beginFlow()
    try {
      await api.abandonGame()
    } catch (error) {
      const failure = toApiError(error)
      if (failure.status !== 404) throw failure                                         
    }
    if (isCurrent()) dispatch({ type: 'GAME_ABANDONED' })
  }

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
    spentTokens.add(puzzle.challengeToken)                                              

    const isCurrent = beginFlow()
    dispatch({ type: 'RECOVERY_ANSWER_SUBMITTING' })

    try {
      const result = await api.submitRecoveryAnswer({ challengeToken: puzzle.challengeToken, answer })
      if (!isCurrent()) return
      dispatch({ type: 'RECOVERY_ANSWERED', payload: result })

      if (result.correct) {

        try {
          const game = await api.resumeGame()
          if (isCurrent()) dispatch({ type: 'GAME_SYNCED', payload: game })
        } catch {
          return
        }
      } else {
        await loadRecoveryPuzzle()                                               
      }
    } catch (error) {
      if (!isCurrent()) return
      dispatch({ type: 'RECOVERY_ERROR', payload: toApiError(error).message })
    }
  }

  function expireRecoveryPuzzle(): Promise<void> {
    const { phase, recovery } = getState()
    if (phase !== 'recovery' || recovery.status !== 'ready') return Promise.resolve()
    return loadRecoveryPuzzle()
  }

  function completeRecovery(): void {
    dispatch({ type: 'RECOVERY_COMPLETED' })
  }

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
