import { describe, expect, it } from 'vitest'
import {
  makeAnswer,
  makeGame,
  makePuzzle,
  makeRound,
} from '../testUtils'
import type { GameEvent } from './gameEvents'
import { eventsForAnswer, eventsForReconciliation, eventsForTimeout } from './gameEvents'
import { gameReducer, initialGameState, type GameUiState } from './gameReducer'

function run(events: GameEvent[], from: GameUiState = initialGameState): GameUiState {
  return events.reduce(gameReducer, from)
}

const ready = () =>
  run([
    { type: 'GAME_STARTED', payload: makeGame() },
    { type: 'ROUND_LOADING' },
    { type: 'ROUND_LOADED', payload: makeRound() },
  ])

describe('gameReducer - round lifecycle', () => {
  it('moves GAME_STARTED -> loading, then ROUND_LOADED -> ready with the server deadline', () => {
    const started = gameReducer(initialGameState, { type: 'GAME_STARTED', payload: makeGame() })
    expect(started.phase).toBe('loading')

    const loaded = gameReducer(started, { type: 'ROUND_LOADED', payload: makeRound() })
    expect(loaded.phase).toBe('ready')
    expect(loaded.round?.challengeToken).toBe('token-1')
    expect(loaded.game?.deadlineAt).toBe(makeRound().deadlineAt)
  })

  it('sends a game that needs recovery straight to the recovery phase', () => {
    const state = gameReducer(initialGameState, {
      type: 'GAME_RESUMED',
      payload: makeGame({ remainingLives: 0, recoveryRequired: true, status: 'RECOVERY_REQUIRED' }),
    })
    expect(state.phase).toBe('recovery')
  })

  it('ANSWER_SUBMITTING enters the submitting state', () => {
    const next = gameReducer(ready(), { type: 'ANSWER_SUBMITTING' })
    expect(next.phase).toBe('submitting')
  })

  it('ANSWER_SUBMITTED updates the displayed score, lives and feedback from the server', () => {
    const submitting = gameReducer(ready(), { type: 'ANSWER_SUBMITTING' })
    const next = gameReducer(submitting, {
      type: 'ANSWER_SUBMITTED',
      payload: makeAnswer({ pointsAwarded: 42.5, state: makeGame({ currentScore: 42.5, currentRound: 2 }) }),
    })

    expect(next.phase).toBe('feedback')
    expect(next.game?.currentScore).toBe(42.5)
    expect(next.game?.currentRound).toBe(2)
    expect(next.feedback).toEqual({ kind: 'correct', pointsAwarded: 42.5 })
    expect(next.round).toBeNull() // the spent challenge token is dropped
  })

  it('reports a wrong answer as incorrect feedback', () => {
    const submitting = gameReducer(ready(), { type: 'ANSWER_SUBMITTING' })
    const next = gameReducer(submitting, {
      type: 'ANSWER_SUBMITTED',
      payload: makeAnswer({ correct: false, pointsAwarded: 0, state: makeGame({ remainingLives: 2, livesLost: 1 }) }),
    })
    expect(next.feedback?.kind).toBe('incorrect')
  })

  it('ROUND_TIMEOUT disables answering for the deadline on screen, exactly once', () => {
    const timedOut = gameReducer(ready(), {
      type: 'ROUND_TIMEOUT',
      payload: { deadlineAt: makeRound().deadlineAt },
    })
    expect(timedOut.phase).toBe('timingOut')

    // A second event for the same deadline finds the phase already changed.
    const again = gameReducer(timedOut, { type: 'ROUND_TIMEOUT', payload: { deadlineAt: makeRound().deadlineAt } })
    expect(again).toBe(timedOut)
  })

  it('ignores a ROUND_TIMEOUT for a different (stale) deadline', () => {
    const state = ready()
    const next = gameReducer(state, { type: 'ROUND_TIMEOUT', payload: { deadlineAt: '2000-01-01T00:00:00Z' } })
    expect(next).toBe(state)
  })

  it('TIMEOUT_CONFIRMED shows timeout feedback with the server state', () => {
    const timingOut = run([{ type: 'ROUND_TIMEOUT', payload: { deadlineAt: makeRound().deadlineAt } }], ready())
    const next = gameReducer(timingOut, {
      type: 'TIMEOUT_CONFIRMED',
      payload: makeGame({ remainingLives: 2, livesLost: 1 }),
    })
    expect(next.phase).toBe('feedback')
    expect(next.feedback?.kind).toBe('timeout')
    expect(next.game?.livesLost).toBe(1)
  })
})

describe('gameReducer - consequences of server responses', () => {
  it('LIFE_LOST uses the server-provided remaining lives, not "previous minus one"', () => {
    const state = run([{ type: 'GAME_STARTED', payload: makeGame({ remainingLives: 5 }) }])
    const next = gameReducer(state, { type: 'LIFE_LOST', payload: { remainingLives: 2 } })
    expect(next.game?.remainingLives).toBe(2) // would be 4 if computed locally
    expect(next.lifeLossCount).toBe(1)
  })

  it('LEVEL_COMPLETED opens the completion feedback', () => {
    const feedback = run(
      [
        { type: 'ANSWER_SUBMITTING' },
        { type: 'ANSWER_SUBMITTED', payload: makeAnswer({ completedLevel: { level: 2, score: 301, nextLevel: 3 } }) },
      ],
      ready(),
    )
    const next = gameReducer(feedback, { type: 'LEVEL_COMPLETED', payload: { level: 2, score: 301, nextLevel: 3 } })
    expect(next.phase).toBe('levelComplete')
    expect(next.completedLevel).toEqual({ level: 2, score: 301, nextLevel: 3 })
  })

  it('RECOVERY_REQUIRED changes the gameplay flow to recovery', () => {
    const feedback = run(
      [
        { type: 'ANSWER_SUBMITTING' },
        {
          type: 'ANSWER_SUBMITTED',
          payload: makeAnswer({
            correct: false,
            state: makeGame({ remainingLives: 0, recoveryRequired: true, status: 'RECOVERY_REQUIRED' }),
          }),
        },
      ],
      ready(),
    )
    const next = gameReducer(feedback, { type: 'RECOVERY_REQUIRED' })
    expect(next.phase).toBe('recovery')
    expect(next.round).toBeNull()
  })

  it('GAME_ERROR produces an error state carrying the message', () => {
    const next = gameReducer(ready(), { type: 'GAME_ERROR', payload: 'The puzzle service is unavailable' })
    expect(next.phase).toBe('error')
    expect(next.error).toBe('The puzzle service is unavailable')
  })

  it('GAME_ABANDONED returns to a clean idle state', () => {
    expect(gameReducer(ready(), { type: 'GAME_ABANDONED' })).toEqual(initialGameState)
  })
})

describe('gameReducer - stale and invalid events are ignored', () => {
  it('ignores an answer response when no answer is in flight (stale response)', () => {
    const state = ready() // phase 'ready': nothing was submitted
    const next = gameReducer(state, { type: 'ANSWER_SUBMITTED', payload: makeAnswer() })
    expect(next).toBe(state)
  })

  it('ignores ROUND_LOADED that arrives after the round was already answered', () => {
    const feedback = run(
      [{ type: 'ANSWER_SUBMITTING' }, { type: 'ANSWER_SUBMITTED', payload: makeAnswer() }],
      ready(),
    )
    const next = gameReducer(feedback, { type: 'ROUND_LOADED', payload: makeRound({ challengeToken: 'old' }) })
    expect(next).toBe(feedback)
    expect(next.round).toBeNull()
  })

  it('does not allow submitting twice (second ANSWER_SUBMITTING is a no-op)', () => {
    const submitting = gameReducer(ready(), { type: 'ANSWER_SUBMITTING' })
    expect(gameReducer(submitting, { type: 'ANSWER_SUBMITTING' })).toBe(submitting)
  })

  it('does not mutate the previous state object', () => {
    const before = ready()
    const snapshot = JSON.stringify(before)
    gameReducer(before, { type: 'ANSWER_SUBMITTING' })
    gameReducer(before, { type: 'LIFE_LOST', payload: { remainingLives: 0 } })
    expect(JSON.stringify(before)).toBe(snapshot)
  })
})

describe('gameReducer - recovery', () => {
  const inRecovery = () =>
    run([
      {
        type: 'GAME_RESUMED',
        payload: makeGame({ remainingLives: 0, recoveryRequired: true, status: 'RECOVERY_REQUIRED' }),
      },
      { type: 'RECOVERY_PUZZLE_LOADING' },
      { type: 'RECOVERY_PUZZLE_LOADED', payload: makePuzzle() },
    ])

  it('loads a puzzle, accepts a submission and solves it', () => {
    const state = inRecovery()
    expect(state.recovery.status).toBe('ready')

    const submitting = gameReducer(state, { type: 'RECOVERY_ANSWER_SUBMITTING' })
    expect(submitting.recovery.status).toBe('submitting')

    const solved = gameReducer(submitting, {
      type: 'RECOVERY_ANSWERED',
      payload: { correct: true, remainingLives: 1, recoveryRequired: false },
    })
    expect(solved.recovery.status).toBe('solved')
    expect(solved.game?.remainingLives).toBe(1)
    expect(solved.game?.recoveryRequired).toBe(false)

    const completed = gameReducer(solved, { type: 'RECOVERY_COMPLETED' })
    expect(completed.phase).toBe('loading')
  })

  it('a wrong answer discards the spent puzzle and asks for a new one', () => {
    const submitting = gameReducer(inRecovery(), { type: 'RECOVERY_ANSWER_SUBMITTING' })
    const wrong = gameReducer(submitting, {
      type: 'RECOVERY_ANSWERED',
      payload: { correct: false, remainingLives: 0, recoveryRequired: true },
    })
    expect(wrong.phase).toBe('recovery')
    expect(wrong.recovery.status).toBe('idle')
    expect(wrong.recovery.puzzle).toBeNull() // the old token can never be reused
    expect(wrong.recovery.lastResult?.correct).toBe(false)
  })

  it('cannot complete recovery before it was solved', () => {
    const state = inRecovery()
    expect(gameReducer(state, { type: 'RECOVERY_COMPLETED' })).toBe(state)
  })
})

describe('event mappers (backend response -> events)', () => {
  it('a correct answer yields only ANSWER_SUBMITTED', () => {
    expect(eventsForAnswer(makeAnswer()).map((e) => e.type)).toEqual(['ANSWER_SUBMITTED'])
  })

  it('a wrong answer also yields LIFE_LOST with the server lives', () => {
    const events = eventsForAnswer(makeAnswer({ correct: false, state: makeGame({ remainingLives: 1 }) }))
    expect(events.map((e) => e.type)).toEqual(['ANSWER_SUBMITTED', 'LIFE_LOST'])
    expect(events[1]).toEqual({ type: 'LIFE_LOST', payload: { remainingLives: 1 } })
  })

  it('a wrong answer that exhausts lives also yields RECOVERY_REQUIRED', () => {
    const events = eventsForAnswer(
      makeAnswer({ correct: false, state: makeGame({ remainingLives: 0, recoveryRequired: true }) }),
    )
    expect(events.map((e) => e.type)).toEqual(['ANSWER_SUBMITTED', 'LIFE_LOST', 'RECOVERY_REQUIRED'])
  })

  it('a completed level yields LEVEL_COMPLETED', () => {
    const events = eventsForAnswer(makeAnswer({ completedLevel: { level: 1, score: 301, nextLevel: 2 } }))
    expect(events.map((e) => e.type)).toEqual(['ANSWER_SUBMITTED', 'LEVEL_COMPLETED'])
  })

  it('a timeout yields TIMEOUT_CONFIRMED + LIFE_LOST (+ RECOVERY_REQUIRED when out of lives)', () => {
    expect(eventsForTimeout(makeGame({ remainingLives: 2 })).map((e) => e.type)).toEqual([
      'TIMEOUT_CONFIRMED',
      'LIFE_LOST',
    ])
    expect(
      eventsForTimeout(makeGame({ remainingLives: 0, recoveryRequired: true })).map((e) => e.type),
    ).toEqual(['TIMEOUT_CONFIRMED', 'LIFE_LOST', 'RECOVERY_REQUIRED'])
  })

  it('reconciliation reports a lost life only when the server counter rose', () => {
    const before = makeGame({ livesLost: 0 })
    expect(eventsForReconciliation(before, makeGame({ livesLost: 1 }), 'unknown')[0].type).toBe('ROUND_RECONCILED')
    expect(eventsForReconciliation(before, makeGame({ livesLost: 1 }), 'timeout')[0].type).toBe('TIMEOUT_CONFIRMED')
    expect(eventsForReconciliation(before, makeGame({ livesLost: 0 }), 'unknown')[0].type).toBe('GAME_RESUMED')
    expect(eventsForReconciliation(null, makeGame({ livesLost: 1 }), 'unknown')[0].type).toBe('GAME_RESUMED')
  })
})
