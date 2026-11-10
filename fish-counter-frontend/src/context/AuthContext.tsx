/* eslint-disable react-refresh/only-export-components -- context module exports a provider and its hook together */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import * as authApi from '../api/authApi'
import { onAuthFailure, tokenStore } from '../api/axios'
import type { LoginRequest, LoginResponse, RegisterRequest, User } from '../types'

export interface AuthContextValue {
  /** The signed-in player, or null. Tokens are never exposed to the UI. */
  user: User | null
  /** One-line message for the login page: signed out, session expired, ... */
  notice: string | null
  login: (credentials: LoginRequest) => Promise<User>
  /** Sign in with the ID token ("credential") returned by Google Identity Services. */
  loginWithGoogle: (credential: string) => Promise<User>
  /** Replace the signed-in user after a profile edit (name / photo). */
  updateUser: (user: User) => void
  register: (request: RegisterRequest) => Promise<User>
  /** Resolves to false if the server session could not be closed (tokens are cleared regardless). */
  logout: () => Promise<boolean>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Owns "who is signed in". Token storage and renewal live in `api/axios.ts`;
 * this provider only reacts to them, so pages never touch token logic.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // The HTTP layer reports when a refresh token is rejected; the route guard
  // then sends the player to the login page because `user` becomes null.
  useEffect(
    () =>
      onAuthFailure(() => {
        setUser(null)
        setNotice('Your session expired. Please sign in again.')
      }),
    [],
  )

  /** Shared by both login methods: store the tokens, then trust only what /auth/me says. */
  const completeLogin = useCallback(async (response: LoginResponse) => {
    // Replace both tokens at once, then verify them against the bearer-protected
    // /auth/me. The canonical user from the server wins over the login payload.
    tokenStore.set(response)
    try {
      const verified = await authApi.me()
      setUser(verified)
      setNotice(null)
      return verified
    } catch (error) {
      tokenStore.clear()
      throw error
    }
  }, [])

  const login = useCallback(
    async (credentials: LoginRequest) => completeLogin(await authApi.login(credentials)),
    [completeLogin],
  )

  const loginWithGoogle = useCallback(
    async (credential: string) => completeLogin(await authApi.loginWithGoogle({ credential })),
    [completeLogin],
  )

  const updateUser = useCallback((updated: User) => setUser(updated), [])

  const register = useCallback((request: RegisterRequest) => authApi.register(request), [])

  const logout = useCallback(async () => {
    let serverSessionClosed = true
    try {
      await authApi.logout()
    } catch {
      // The server session may already be gone, or the backend unreachable.
      // Local credentials are still discarded below.
      serverSessionClosed = false
    } finally {
      // The backend does not revoke issued JWTs on logout; forgetting them is
      // all the client can do.
      tokenStore.clear()
      setUser(null)
      setNotice(
        serverSessionClosed
          ? 'You have been signed out.'
          : 'You were signed out on this device, but the server session could not be closed.',
      )
    }
    return serverSessionClosed
  }, [])

  const value = useMemo(
    () => ({ user, notice, login, loginWithGoogle, updateUser, register, logout }),
    [user, notice, login, loginWithGoogle, updateUser, register, logout],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
