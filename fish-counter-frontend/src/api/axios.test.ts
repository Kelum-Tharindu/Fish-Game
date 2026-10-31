import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  apiClient,
  onAuthFailure,
  refreshClient,
  refreshTokens,
  sessionClient,
  tokenStore,
} from './axios'

const NEW_PAIR = {
  accessToken: 'new-access',
  refreshToken: 'new-refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshExpiresIn: 604800,
}

let api: MockAdapter
let refresh: MockAdapter

beforeEach(() => {
  api = new MockAdapter(apiClient)
  refresh = new MockAdapter(refreshClient)
  tokenStore.clear()
})

afterEach(() => {
  api.restore()
  refresh.restore()
  tokenStore.clear()
})

/** Replies 200 only when the request carries the expected bearer token. */
const requiresToken =
  (token: string) =>
  (config: { headers?: Record<string, unknown> }): [number, unknown?] =>
    config.headers?.Authorization === `Bearer ${token}` ? [200, { ok: true }] : [401]

/** Awaits a request that must fail and returns the normalised error. */
async function failureOf(request: Promise<unknown>): Promise<ApiError> {
  try {
    await request
  } catch (error) {
    return error as ApiError
  }
  throw new Error('Expected the request to be rejected')
}

describe('base URL configuration', () => {
  it('reads the API base URL from VITE_API_BASE_URL for every client', () => {
    const configured = import.meta.env.VITE_API_BASE_URL
    expect(configured).toBe('http://localhost:8080/api/v1')
    expect(apiClient.defaults.baseURL).toBe(configured)
    expect(sessionClient.defaults.baseURL).toBe(configured)
    expect(refreshClient.defaults.baseURL).toBe(configured)
  })

  it('sends cookies only on the session (CSRF) client', () => {
    expect(sessionClient.defaults.withCredentials).toBe(true)
    expect(apiClient.defaults.withCredentials).toBe(false)
    expect(refreshClient.defaults.withCredentials).toBe(false)
  })
})

describe('bearer authentication', () => {
  it('attaches the access token to protected requests', async () => {
    tokenStore.set({ accessToken: 'abc', refreshToken: 'r1' })
    api.onGet('/profile').reply(requiresToken('abc'))

    const response = await apiClient.get('/profile')
    expect(response.data).toEqual({ ok: true })
  })

  it('sends no Authorization header when there is no session', async () => {
    api.onGet('/public').reply((config) => [200, { auth: config.headers?.Authorization ?? null }])
    const response = await apiClient.get('/public')
    expect(response.data).toEqual({ auth: null })
  })
})

describe('token refresh', () => {
  it('refreshes on 401, replaces BOTH tokens and retries the original request', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    api.onGet('/profile').reply(requiresToken('new-access'))
    refresh.onPost('/auth/refresh').reply(200, NEW_PAIR)

    const response = await apiClient.get('/profile')

    expect(response.data).toEqual({ ok: true })
    expect(tokenStore.getAccessToken()).toBe('new-access')
    expect(tokenStore.getRefreshToken()).toBe('new-refresh')
    expect(refresh.history.post).toHaveLength(1)
    expect(JSON.parse(refresh.history.post[0].data)).toEqual({ refreshToken: 'old-refresh' })
  })

  it('never sends a bearer header (or cookies) with the refresh request', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    refresh.onPost('/auth/refresh').reply(200, NEW_PAIR)

    await refreshTokens()

    const request = refresh.history.post[0]
    expect(request.headers?.Authorization).toBeUndefined()
    expect(request.withCredentials).toBeFalsy()
  })

  it('shares ONE refresh between concurrent 401 responses (single-flight)', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    api.onGet(/\/(a|b|c)$/).reply(requiresToken('new-access'))
    refresh
      .onPost('/auth/refresh')
      .reply(() => new Promise((resolve) => setTimeout(() => resolve([200, NEW_PAIR]), 25)))

    const results = await Promise.all([apiClient.get('/a'), apiClient.get('/b'), apiClient.get('/c')])

    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(refresh.history.post).toHaveLength(1) // a second use would burn the rotated token
  })

  it('does not refresh again when another request already rotated the tokens', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    let calls = 0
    api.onGet('/slow').reply(() => {
      calls += 1
      if (calls === 1) {
        // Another request finished a refresh while this one was in flight.
        tokenStore.set({ accessToken: 'new-access', refreshToken: 'new-refresh' })
        return [401]
      }
      return [200, { ok: true }]
    })

    const response = await apiClient.get('/slow')
    expect(response.status).toBe(200)
    expect(refresh.history.post).toHaveLength(0)
  })

  it('retries at most once: a second 401 ends the session instead of looping', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    api.onGet('/profile').reply(401) // still 401 even with a fresh token
    refresh.onPost('/auth/refresh').reply(200, NEW_PAIR)
    const listener = vi.fn()
    const unsubscribe = onAuthFailure(listener)

    await expect(apiClient.get('/profile')).rejects.toMatchObject({ name: 'ApiError', status: 401 })

    expect(api.history.get).toHaveLength(2) // original + exactly one retry
    expect(refresh.history.post).toHaveLength(1)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(tokenStore.hasSession()).toBe(false)
    unsubscribe()
  })

  it('clears the session and notifies listeners when the refresh token is rejected', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'bad-refresh' })
    api.onGet('/profile').reply(401)
    refresh.onPost('/auth/refresh').reply(401, { status: 401, message: 'Invalid refresh token' })
    const listener = vi.fn()
    const unsubscribe = onAuthFailure(listener)

    await expect(apiClient.get('/profile')).rejects.toMatchObject({ status: 401 })

    expect(listener).toHaveBeenCalledTimes(1)
    expect(tokenStore.getAccessToken()).toBeNull()
    expect(tokenStore.getRefreshToken()).toBeNull()
    unsubscribe()
  })

  it('keeps the session when the refresh fails only because the server is unreachable', async () => {
    tokenStore.set({ accessToken: 'old-access', refreshToken: 'old-refresh' })
    api.onGet('/profile').reply(401)
    refresh.onPost('/auth/refresh').networkError()
    const listener = vi.fn()
    const unsubscribe = onAuthFailure(listener)

    await expect(apiClient.get('/profile')).rejects.toMatchObject({ kind: 'network' })

    expect(listener).not.toHaveBeenCalled()
    expect(tokenStore.getRefreshToken()).toBe('old-refresh') // can try again later
    unsubscribe()
  })

  it('treats a 401 with no session at all as an authentication failure', async () => {
    api.onGet('/profile').reply(401)
    const listener = vi.fn()
    const unsubscribe = onAuthFailure(listener)

    await expect(apiClient.get('/profile')).rejects.toMatchObject({ status: 401 })

    expect(listener).toHaveBeenCalledTimes(1)
    expect(refresh.history.post).toHaveLength(0) // nothing to exchange
    unsubscribe()
  })

  it('does not run the refresh logic for session-client (login) 401s', async () => {
    const session = new MockAdapter(sessionClient)
    session.onPost('/auth/login').reply(401, { status: 401, message: 'Invalid credentials' })
    const listener = vi.fn()
    const unsubscribe = onAuthFailure(listener)

    await expect(sessionClient.post('/auth/login', {})).rejects.toMatchObject({
      status: 401,
      serverMessage: 'Invalid credentials',
    })

    expect(listener).not.toHaveBeenCalled()
    expect(refresh.history.post).toHaveLength(0)
    session.restore()
    unsubscribe()
  })
})

describe('error normalisation', () => {
  it('uses the backend message for controller errors', async () => {
    api.onPost('/game/start').reply(409, {
      status: 409,
      message: 'An active game already exists',
      timestamp: '2026-11-01T12:00:00Z',
    })

    const error = await failureOf(apiClient.post('/game/start'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      kind: 'http',
      status: 409,
      message: 'An active game already exists',
      serverMessage: 'An active game already exists',
      timestamp: '2026-11-01T12:00:00Z',
    })
  })

  it('copes with security errors that have no JSON message (403)', async () => {
    api.onPost('/game/answer').reply(403)
    const error = await failureOf(apiClient.post('/game/answer'))
    expect(error).toMatchObject({ status: 403, serverMessage: null })
    expect(error.message).toMatch(/refused|access denied|security token/i)
  })

  it('copes with non-JSON bodies such as an HTML error page', async () => {
    api.onGet('/x').reply(500, '<html><body>Internal Server Error</body></html>')
    const error = await failureOf(apiClient.get('/x'))
    expect(error).toMatchObject({ status: 500, serverMessage: null })
    expect(error.message).not.toContain('<html>')
  })

  it('maps 502 to a friendly puzzle-service message', async () => {
    api.onGet('/game/round').reply(502, { status: 502, message: 'Fish puzzle service unavailable' })
    const error = await failureOf(apiClient.get('/game/round'))
    expect(error.status).toBe(502)
    expect(error.message).toMatch(/puzzle service is unavailable/i)
  })

  it('maps 400 validation failures to a readable message', async () => {
    api.onPost('/auth/register').reply(400, { status: 400, message: 'Invalid request' })
    const error = await failureOf(apiClient.post('/auth/register'))
    expect(error.status).toBe(400)
    expect(error.message).toMatch(/not valid/i)
  })

  it('flags network failures and timeouts as uncertain outcomes', async () => {
    api.onGet('/net').networkError()
    api.onGet('/slow').timeout()

    const network = await failureOf(apiClient.get('/net'))
    const timeout = await failureOf(apiClient.get('/slow'))

    expect(network).toMatchObject({ kind: 'network', status: null })
    expect(timeout).toMatchObject({ kind: 'timeout', status: null })
    expect(network.isOutcomeUncertain).toBe(true)
    expect(timeout.isOutcomeUncertain).toBe(true)
  })
})
