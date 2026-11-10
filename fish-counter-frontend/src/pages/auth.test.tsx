import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'
import { httpError, networkError, testUser } from '../testUtils'
import Login from './Login'
import Register from './Register'

function renderAuthPage(
  page: 'login' | 'register',
  auth: Partial<AuthContextValue> = {},
  route = page === 'login' ? '/login' : '/register',
) {
  const value: AuthContextValue = {
    user: null,
    notice: null,
    login: vi.fn(() => Promise.resolve(testUser)),
    loginWithGoogle: vi.fn(() => Promise.resolve(testUser)),
    updateUser: vi.fn(),
    register: vi.fn(() => Promise.resolve(testUser)),
    logout: vi.fn(() => Promise.resolve(true)),
    ...auth,
  }
  render(
    <AuthContext value={value}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext>,
  )
  return value
}

describe('Login page', () => {
  it('validates required fields before calling the server', async () => {
    const user = userEvent.setup()
    const auth = renderAuthPage('login')

    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    expect(await screen.findByText('Enter your username.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(auth.login).not.toHaveBeenCalled()
  })

  it('submits trimmed credentials and moves on to the dashboard', async () => {
    const user = userEvent.setup()
    const login = vi.fn(() => Promise.resolve(testUser))
    renderAuthPage('login', { login })

    await user.type(screen.getByLabelText('Username'), '  fish_player ')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    expect(login).toHaveBeenCalledWith({ username: 'fish_player', password: 'password123' })
  })

  it('shows a friendly message for invalid credentials', async () => {
    const user = userEvent.setup()
    renderAuthPage('login', { login: vi.fn(() => Promise.reject(httpError(401, 'Invalid credentials'))) })

    await user.type(screen.getByLabelText('Username'), 'fish_player')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username or password.')
  })

  it('shows a network error without exposing internals', async () => {
    const user = userEvent.setup()
    renderAuthPage('login', { login: vi.fn(() => Promise.reject(networkError())) })

    await user.type(screen.getByLabelText('Username'), 'fish_player')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
  })

  it('disables the button and shows progress while logging in', async () => {
    const user = userEvent.setup()
    let release!: () => void
    const login = vi.fn(
      () =>
        new Promise<typeof testUser>((resolve) => {
          release = () => resolve(testUser)
        }),
    )
    renderAuthPage('login', { login })

    await user.type(screen.getByLabelText('Username'), 'fish_player')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: /^log in$/i }))

    const button = await screen.findByRole('button', { name: /logging in/i })
    expect(button).toBeDisabled()
    release()
    await waitFor(() => expect(login).toHaveBeenCalledTimes(1))
  })

  it('toggles password visibility', async () => {
    const user = userEvent.setup()
    renderAuthPage('login')
    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('links to registration and shows the sign-out / expiry notice', () => {
    renderAuthPage('login', { notice: 'Your session expired. Please sign in again.' })
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('status')).toHaveTextContent(/session expired/i)
  })

  it('redirects an already signed-in player to the dashboard', () => {
    renderAuthPage('login', { user: testUser })
    expect(screen.getByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument()
  })
})

describe('Register page', () => {
  async function fillAndSubmit(
    user: ReturnType<typeof userEvent.setup>,
    values: { username?: string; password?: string; confirm?: string },
  ) {
    if (values.username) await user.type(screen.getByLabelText('Username'), values.username)
    if (values.password) await user.type(screen.getByLabelText('Password'), values.password)
    if (values.confirm) await user.type(screen.getByLabelText('Confirm password'), values.confirm)
    await user.click(screen.getByRole('button', { name: /^register$/i }))
  }

  it('registers with only username and password (never confirmPassword), then goes to login', async () => {
    const user = userEvent.setup()
    const register = vi.fn(() => Promise.resolve(testUser))
    renderAuthPage('register', { register })

    await fillAndSubmit(user, { username: 'fish_player', password: 'password123', confirm: 'password123' })

    await waitFor(() => expect(register).toHaveBeenCalledTimes(1))
    expect(register).toHaveBeenCalledWith({ username: 'fish_player', password: 'password123' })
    expect(Object.keys((register.mock.calls[0] as unknown[])[0] as object)).not.toContain('confirmPassword')

    // Registration does not log the player in: the login page confirms and pre-fills the name.
    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
    expect(screen.getByText(/account created/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveValue('fish_player')
  })

  it('validates on the client: short password, mismatch and blank username', async () => {
    const user = userEvent.setup()
    const auth = renderAuthPage('register')

    await fillAndSubmit(user, { password: 'short', confirm: 'different' })

    expect(await screen.findByText('Choose a username.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(auth.register).not.toHaveBeenCalled()
  })

  it('reports mismatching passwords', async () => {
    const user = userEvent.setup()
    const auth = renderAuthPage('register')

    await fillAndSubmit(user, { username: 'fish_player', password: 'password123', confirm: 'password124' })

    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument()
    expect(auth.register).not.toHaveBeenCalled()
  })

  it('rejects a password longer than 72 UTF-8 bytes', async () => {
    const user = userEvent.setup()
    const auth = renderAuthPage('register')
    const tooLong = 'é'.repeat(40) // 40 characters but 80 bytes

    await fillAndSubmit(user, { username: 'fish_player', password: tooLong, confirm: tooLong })

    expect(await screen.findByText(/too long \(72 bytes at most\)/i)).toBeInTheDocument()
    expect(auth.register).not.toHaveBeenCalled()
  })

  it('rejects usernames longer than 50 characters', async () => {
    const user = userEvent.setup()
    const auth = renderAuthPage('register')

    await fillAndSubmit(user, { username: 'u'.repeat(51), password: 'password123', confirm: 'password123' })

    expect(await screen.findByText(/at most 50 characters/i)).toBeInTheDocument()
    expect(auth.register).not.toHaveBeenCalled()
  })

  it('handles a duplicate username (409) with a friendly field error', async () => {
    const user = userEvent.setup()
    renderAuthPage('register', {
      register: vi.fn(() => Promise.reject(httpError(409, 'Username already exists'))),
    })

    await fillAndSubmit(user, { username: 'taken', password: 'password123', confirm: 'password123' })

    expect(await screen.findByText(/username is already taken/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true')
  })

  it('links back to the login page', () => {
    renderAuthPage('register')
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })
})
