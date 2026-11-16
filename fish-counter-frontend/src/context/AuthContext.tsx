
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

  user: User | null

  notice: string | null
  login: (credentials: LoginRequest) => Promise<User>

  loginWithGoogle: (credential: string) => Promise<User>

  updateUser: (user: User) => void
  register: (request: RegisterRequest) => Promise<User>

  logout: () => Promise<boolean>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(
    () =>
      onAuthFailure(() => {
        setUser(null)
        setNotice('Your session expired. Please sign in again.')
      }),
    [],
  )

  const completeLogin = useCallback(async (response: LoginResponse) => {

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

      serverSessionClosed = false
    } finally {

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
