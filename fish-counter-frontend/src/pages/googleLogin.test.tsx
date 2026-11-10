import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'
import { httpError, networkError, testUser } from '../testUtils'
import Login from './Login'
import Register from './Register'

// A stand-in for Google's own button: clicking it "picks an account".
vi.mock('../components/GoogleSignInButton', () => ({
  default: ({ onCredential, text }: { onCredential: (credential: string) => void; text?: string }) => (
    <button type="button" onClick={() => onCredential('google-id-token')}>
      Google button ({text})
    </button>
  ),
}))

function renderPage(page: 'login' | 'register', auth: Partial<AuthContextValue> = {}) {
  const value: AuthContextValue = {
    user: null,
    notice: null,
    login: vi.fn(),
    loginWithGoogle: vi.fn(() => Promise.resolve(testUser)),
    updateUser: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(() => Promise.resolve(true)),
    ...auth,
  }
  render(
    <AuthContext value={value}>
      <MemoryRouter initialEntries={[page === 'login' ? '/login' : '/register']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Routes>
      </MemoryRouter>
    </AuthContext>,
  )
  return value
}

describe.each([
  ['login', 'signin_with'],
  ['register', 'signup_with'],
] as const)('%s page - Continue with Google', (page, wording) => {
  it('offers the Google button with matching wording', () => {
    renderPage(page)
    expect(screen.getByRole('button', { name: `Google button (${wording})` })).toBeInTheDocument()
  })

  it('signs in with the ID token Google returns', async () => {
    const user = userEvent.setup()
    const auth = renderPage(page)

    await user.click(screen.getByRole('button', { name: /google button/i }))

    expect(auth.loginWithGoogle).toHaveBeenCalledWith('google-id-token')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a friendly message when the server is not set up for Google (503)', async () => {
    const user = userEvent.setup()
    renderPage(page, {
      loginWithGoogle: vi.fn(() => Promise.reject(httpError(503, 'Google sign-in is not configured on the server'))),
    })

    await user.click(screen.getByRole('button', { name: /google button/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Google sign-in is not set up on the server yet.')
  })

  it('shows a rejected or expired token (401) and network failures without crashing', async () => {
    const user = userEvent.setup()
    const loginWithGoogle = vi
      .fn()
      .mockRejectedValueOnce(httpError(401, 'Invalid Google sign-in token'))
      .mockRejectedValueOnce(networkError())
    renderPage(page, { loginWithGoogle })

    await user.click(screen.getByRole('button', { name: /google button/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Google sign-in failed. Please try again.')

    await user.click(screen.getByRole('button', { name: /google button/i }))
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument()
  })
})
