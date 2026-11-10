import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { login, logout, me, register } from './authApi'
import { apiClient, refreshClient, sessionClient, tokenStore } from './axios'

const CSRF = { token: 'csrf-abc', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }

let session: MockAdapter
let bearer: MockAdapter

beforeEach(() => {
  session = new MockAdapter(sessionClient)
  bearer = new MockAdapter(apiClient)
  session.onGet('/auth/csrf').reply(200, CSRF)
  tokenStore.clear()
})

afterEach(() => {
  session.restore()
  bearer.restore()
  tokenStore.clear()
  void refreshClient
})

describe('registration', () => {
  it('fetches a CSRF token first, then POSTs the JSON body with the CSRF header', async () => {
    session.onPost('/auth/register').reply(201, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })

    const user = await register({ username: 'fish_player', password: 'password123' })

    // Fields an older backend omits are filled in with defaults (see userMapper).
    expect(user).toEqual({ id: 1, username: 'fish_player', role: 'ROLE_PLAYER', displayName: 'fish_player', email: null, avatar: null, googleAccount: false })
    expect(session.history.get[0].url).toBe('/auth/csrf')
    const post = session.history.post[0]
    expect(post.url).toBe('/auth/register')
    expect(JSON.parse(post.data)).toEqual({ username: 'fish_player', password: 'password123' })
    expect(post.headers?.['X-CSRF-TOKEN']).toBe('csrf-abc')
    expect(post.headers?.['Content-Type']).toMatch(/application\/json/)
  })

  it('uses the session cookie and never an Authorization header', async () => {
    tokenStore.set({ accessToken: 'leftover', refreshToken: 'leftover' }) // even if tokens exist
    session.onPost('/auth/register').reply(201, { id: 2, username: 'x', role: 'ROLE_PLAYER' })

    await register({ username: 'x', password: 'password123' })

    for (const request of [...session.history.get, ...session.history.post]) {
      expect(request.withCredentials).toBe(true)
      expect(request.headers?.Authorization).toBeUndefined()
    }
  })

  it('rejects with the 409 status for a duplicate username', async () => {
    session.onPost('/auth/register').reply(409, { status: 409, message: 'Username already exists' })
    await expect(register({ username: 'taken', password: 'password123' })).rejects.toMatchObject({
      status: 409,
      serverMessage: 'Username already exists',
    })
  })

  it('honours a different CSRF header name from the server', async () => {
    session.reset()
    session.onGet('/auth/csrf').reply(200, { ...CSRF, headerName: 'X-XSRF-TOKEN' })
    session.onPost('/auth/register').reply(201, { id: 1, username: 'x', role: 'ROLE_PLAYER' })

    await register({ username: 'x', password: 'password123' })

    expect(session.history.post[0].headers?.['X-XSRF-TOKEN']).toBe('csrf-abc')
  })
})

describe('login', () => {
  const loginResponse = {
    id: 1,
    username: 'fish_player',
    role: 'ROLE_PLAYER',
    accessToken: 'jwt',
    refreshToken: 'refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    refreshExpiresIn: 604800,
  }

  it('POSTs credentials with the CSRF header and returns the token response', async () => {
    session.onPost('/auth/login').reply(200, loginResponse)

    const result = await login({ username: 'fish_player', password: 'password123' })

    expect(result).toEqual(loginResponse)
    const post = session.history.post[0]
    expect(JSON.parse(post.data)).toEqual({ username: 'fish_player', password: 'password123' })
    expect(post.headers?.['X-CSRF-TOKEN']).toBe('csrf-abc')
    expect(post.headers?.Authorization).toBeUndefined()
    expect(post.withCredentials).toBe(true)
  })

  it('surfaces invalid credentials as a 401 ApiError', async () => {
    session.onPost('/auth/login').reply(401, { status: 401, message: 'Invalid credentials' })
    await expect(login({ username: 'a', password: 'wrongpass' })).rejects.toMatchObject({ status: 401 })
  })

  it('surfaces a CSRF rejection as 403', async () => {
    session.onPost('/auth/login').reply(403)
    await expect(login({ username: 'a', password: 'password123' })).rejects.toMatchObject({ status: 403 })
  })
})

describe('current user and logout', () => {
  it('GET /auth/me uses the bearer token', async () => {
    tokenStore.set({ accessToken: 'jwt', refreshToken: 'r' })
    bearer.onGet('/auth/me').reply((config) => [
      config.headers?.Authorization === 'Bearer jwt' ? 200 : 401,
      { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' },
    ])

    await expect(me()).resolves.toMatchObject({ username: 'fish_player' })
  })

  it('logout gets a FRESH CSRF token and POSTs with the session cookie, no bearer', async () => {
    tokenStore.set({ accessToken: 'jwt', refreshToken: 'r' })
    session.onPost('/auth/logout').reply(204)

    await logout()

    const post = session.history.post[0]
    expect(post.url).toBe('/auth/logout')
    expect(post.headers?.['X-CSRF-TOKEN']).toBe('csrf-abc')
    expect(post.headers?.Authorization).toBeUndefined()
    expect(post.withCredentials).toBe(true)
    expect(session.history.get).toHaveLength(1) // the fresh CSRF fetch
  })
})
