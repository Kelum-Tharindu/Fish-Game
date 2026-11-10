import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { apiClient, refreshClient, sessionClient, tokenStore } from '../api/axios'
import ProtectedRoute from '../components/ProtectedRoute'
import Login from '../pages/Login'
import { AuthProvider, useAuth } from './AuthContext'

const CSRF = { token: 'csrf-abc', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }
const LOGIN_RESPONSE = {
  id: 1,
  username: 'fish_player',
  role: 'ROLE_PLAYER',
  accessToken: 'jwt-1',
  refreshToken: 'refresh-1',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshExpiresIn: 604800,
}

let session: MockAdapter
let bearer: MockAdapter
let refresh: MockAdapter

beforeEach(() => {
  session = new MockAdapter(sessionClient)
  bearer = new MockAdapter(apiClient)
  refresh = new MockAdapter(refreshClient)
  session.onGet('/auth/csrf').reply(200, CSRF)
  tokenStore.clear()
})

afterEach(() => {
  session.restore()
  bearer.restore()
  refresh.restore()
  tokenStore.clear()
})

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>

describe('AuthProvider', () => {
  it('login: stores tokens centrally, verifies them with /auth/me and exposes the user', async () => {
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply((config) =>
      config.headers?.Authorization === 'Bearer jwt-1'
        ? [200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' }]
        : [401],
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    expect(result.current.user).toBeNull()

    await act(() => result.current.login({ username: 'fish_player', password: 'password123' }))

    expect(result.current.user).toEqual({ id: 1, username: 'fish_player', role: 'ROLE_PLAYER', displayName: 'fish_player', email: null, avatar: null, googleAccount: false })
    expect(tokenStore.getAccessToken()).toBe('jwt-1')
    expect(tokenStore.getRefreshToken()).toBe('refresh-1')
    // The user object handed to the UI never contains tokens.
    expect(JSON.stringify(result.current.user)).not.toContain('jwt-1')
  })

  it('login: invalid credentials leave the player signed out', async () => {
    session.onPost('/auth/login').reply(401, { status: 401, message: 'Invalid credentials' })
    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(
      act(() => result.current.login({ username: 'fish_player', password: 'wrongpass' })),
    ).rejects.toMatchObject({ status: 401 })

    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('login: a failed /auth/me verification discards the tokens', async () => {
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply(500)
    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(
      act(() => result.current.login({ username: 'fish_player', password: 'password123' })),
    ).rejects.toMatchObject({ status: 500 })

    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('logout: ends the server session, clears tokens and user', async () => {
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    session.onPost('/auth/logout').reply(204)
    bearer.onGet('/auth/me').reply(200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(() => result.current.login({ username: 'fish_player', password: 'password123' }))

    let closed = false
    await act(async () => {
      closed = await result.current.logout()
    })

    expect(closed).toBe(true)
    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
    expect(session.history.post.some((r) => r.url === '/auth/logout')).toBe(true)
    expect(result.current.notice).toBe('You have been signed out.')
  })

  it('logout: still clears everything locally when the server cannot be reached', async () => {
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    session.onPost('/auth/logout').networkError()
    bearer.onGet('/auth/me').reply(200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(() => result.current.login({ username: 'fish_player', password: 'password123' }))

    let closed = true
    await act(async () => {
      closed = await result.current.logout()
    })

    expect(closed).toBe(false)
    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
    expect(result.current.notice).toMatch(/could not be closed/i)
  })

  it('signs the player out with a notice when the refresh token is rejected', async () => {
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply(200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })
    bearer.onGet('/profile').reply(401)
    refresh.onPost('/auth/refresh').reply(401)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(() => result.current.login({ username: 'fish_player', password: 'password123' }))
    expect(result.current.user).not.toBeNull()

    await act(async () => {
      await apiClient.get('/profile').catch(() => undefined)
    })

    expect(result.current.user).toBeNull()
    expect(result.current.notice).toMatch(/session expired/i)
  })
})

describe('ProtectedRoute', () => {
  function renderRoutes(initialPath: string) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<h1>Secret dashboard</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
  }

  it('redirects signed-out visitors to the login page', () => {
    renderRoutes('/dashboard')
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/please log in to continue/i)
  })

  it('lets a player in after logging in and returns them to where they were heading', async () => {
    const user = userEvent.setup()
    session.onPost('/auth/login').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply(200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })
    renderRoutes('/dashboard')

    await user.type(screen.getByLabelText('Username'), 'fish_player')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    expect(await screen.findByRole('heading', { name: 'Secret dashboard' })).toBeInTheDocument()
    await waitFor(() => expect(tokenStore.hasSession()).toBe(true))
  })
})

describe('AuthProvider - Google sign-in and profile updates', () => {
  const GOOGLE_USER = {
    id: 7,
    username: 'dana_diver',
    role: 'ROLE_PLAYER',
    displayName: 'Dana Diver',
    email: 'dana@example.com',
    avatar: 'https://lh3.googleusercontent.com/a/photo',
    googleAccount: true,
  }

  it('loginWithGoogle: sends the ID token, stores the app tokens and trusts only /auth/me', async () => {
    session.onPost('/auth/google').reply(200, { ...LOGIN_RESPONSE, id: 7, username: 'dana_diver' })
    bearer.onGet('/auth/me').reply((config) =>
      config.headers?.Authorization === 'Bearer jwt-1' ? [200, GOOGLE_USER] : [401],
    )
    const { result } = renderHook(() => useAuth(), { wrapper })

    await act(() => result.current.loginWithGoogle('google-id-token'))

    expect(JSON.parse(session.history.post[0].data)).toEqual({ credential: 'google-id-token' })
    expect(result.current.user).toEqual(GOOGLE_USER)
    expect(tokenStore.getAccessToken()).toBe('jwt-1')
    expect(tokenStore.getRefreshToken()).toBe('refresh-1')
    // The Google ID token itself is never kept anywhere in app state.
    expect(JSON.stringify(result.current.user)).not.toContain('google-id-token')
  })

  it('loginWithGoogle: a rejected token leaves the player signed out with no tokens', async () => {
    session.onPost('/auth/google').reply(401, { status: 401, message: 'Invalid Google sign-in token' })
    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(act(() => result.current.loginWithGoogle('forged'))).rejects.toMatchObject({ status: 401 })

    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('loginWithGoogle: clears the tokens again if /auth/me does not confirm them', async () => {
    session.onPost('/auth/google').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply(500)
    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(act(() => result.current.loginWithGoogle('google-id-token'))).rejects.toBeDefined()

    expect(result.current.user).toBeNull()
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('updateUser: replaces the signed-in user after a profile edit', async () => {
    session.onPost('/auth/google').reply(200, LOGIN_RESPONSE)
    bearer.onGet('/auth/me').reply(200, GOOGLE_USER)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(() => result.current.loginWithGoogle('google-id-token'))

    act(() => result.current.updateUser({ ...GOOGLE_USER, displayName: 'Captain Fin', avatar: 'data:image/jpeg;base64,AAAA' }))

    expect(result.current.user?.displayName).toBe('Captain Fin')
    expect(result.current.user?.avatar).toBe('data:image/jpeg;base64,AAAA')
    expect(result.current.user?.username).toBe('dana_diver') // the login name never changes
  })
})
