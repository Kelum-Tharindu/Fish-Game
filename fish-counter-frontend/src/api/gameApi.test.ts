import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { apiClient, tokenStore } from './axios'
import {
  abandonGame,
  getRecoveryPuzzle,
  getRound,
  restartLevel,
  resumeGame,
  startGame,
  submitAnswer,
  submitRecoveryAnswer,
  timeoutRound,
} from './gameApi'
import { getLeaderboard, getProfile } from './playerApi'

let mock: MockAdapter

beforeEach(() => {
  mock = new MockAdapter(apiClient)
  mock.onAny().reply(200, {})
  tokenStore.set({ accessToken: 'jwt-123', refreshToken: 'refresh' })
})

afterEach(() => {
  mock.restore()
  tokenStore.clear()
})

function lastRequest(method: 'get' | 'post') {
  const history = mock.history[method]
  return history[history.length - 1]
}

describe('game endpoints', () => {
  it('POST /game/start sends only the difficulty by default', async () => {
    await startGame('EASY')
    const request = lastRequest('post')
    expect(request.url).toBe('/game/start')
    expect(JSON.parse(request.data)).toEqual({ difficulty: 'EASY' })
  })

  it('POST /game/start includes the level when one is chosen', async () => {
    await startGame('HARD', 3)
    expect(JSON.parse(lastRequest('post').data)).toEqual({ difficulty: 'HARD', level: 3 })
  })

  it('GET /game/round', async () => {
    await getRound()
    expect(lastRequest('get').url).toBe('/game/round')
  })

  it('POST /game/answer sends the exact token and numeric answer', async () => {
    await submitAnswer({ challengeToken: 'tok-1', answer: 4 })
    const request = lastRequest('post')
    expect(request.url).toBe('/game/answer')
    expect(JSON.parse(request.data)).toEqual({ challengeToken: 'tok-1', answer: 4 })
  })

  it('POST /game/timeout echoes the deadline string unchanged', async () => {
    const deadline = '2026-11-01T12:00:30.123456Z'                                       
    await timeoutRound(deadline)
    const request = lastRequest('post')
    expect(request.url).toBe('/game/timeout')
    expect(JSON.parse(request.data)).toEqual({ deadlineAt: deadline })
  })

  it('GET /game/resume, POST /game/restart, POST /game/abandon', async () => {
    await resumeGame()
    expect(lastRequest('get').url).toBe('/game/resume')
    await restartLevel()
    expect(lastRequest('post').url).toBe('/game/restart')
    await abandonGame()
    expect(lastRequest('post').url).toBe('/game/abandon')
    expect(mock.history.post).toHaveLength(2)
  })

  it('recovery: GET /recovery/puzzle and POST /recovery/answer', async () => {
    await getRecoveryPuzzle()
    expect(lastRequest('get').url).toBe('/recovery/puzzle')
    await submitRecoveryAnswer({ challengeToken: 'rec-1', answer: 7 })
    const request = lastRequest('post')
    expect(request.url).toBe('/recovery/answer')
    expect(JSON.parse(request.data)).toEqual({ challengeToken: 'rec-1', answer: 7 })
  })

  it('every protected request carries the bearer token and no cookies', async () => {
    await Promise.all([startGame('EASY'), getRound(), resumeGame(), getProfile(), getLeaderboard('EASY')])
    const all = [...mock.history.get, ...mock.history.post]
    expect(all).toHaveLength(5)
    for (const request of all) {
      expect(request.headers?.Authorization).toBe('Bearer jwt-123')
      expect(request.withCredentials).toBeFalsy()
    }
  })
})

describe('player endpoints', () => {
  it('GET /profile', async () => {
    await getProfile()
    expect(lastRequest('get').url).toBe('/profile')
  })

  it('GET /leaderboard/{difficulty} with page and size query parameters', async () => {
    await getLeaderboard('HARDEST', 2, 5)
    const request = lastRequest('get')
    expect(request.url).toBe('/leaderboard/HARDEST')
    expect(request.params).toEqual({ page: 2, size: 5 })
  })

  it('uses page 0 and size 20 by default', async () => {
    await getLeaderboard('EASY')
    expect(lastRequest('get').params).toEqual({ page: 0, size: 20 })
  })
})

describe('error status handling', () => {
  it.each([400, 401, 403, 404, 409, 502])('rejects with an ApiError carrying status %i', async (status) => {
    tokenStore.clear()                                                         
    mock.reset()
    mock.onGet('/game/round').reply(status, { status, message: `msg ${status}` })

    await expect(getRound()).rejects.toMatchObject({ name: 'ApiError', status })
  })
})
