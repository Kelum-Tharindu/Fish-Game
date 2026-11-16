import type {
  CsrfToken,
  GoogleLoginRequest,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  TokenPair,
  User,
} from '../types'
import { apiClient, refreshTokens, sessionClient } from './axios'
import { toUser } from './userMapper'

export async function fetchCsrfToken(): Promise<CsrfToken> {
  const { data } = await sessionClient.get<CsrfToken>('/auth/csrf')
  return data
}

async function csrfHeaders(): Promise<Record<string, string>> {
  const csrf = await fetchCsrfToken()
  return { [csrf.headerName || 'X-CSRF-TOKEN']: csrf.token }
}

export async function register(request: RegisterRequest): Promise<User> {
  const { data } = await sessionClient.post<User>('/auth/register', request, {
    headers: await csrfHeaders(),
  })
  return toUser(data)
}

export async function login(request: LoginRequest): Promise<LoginResponse> {
  const { data } = await sessionClient.post<LoginResponse>('/auth/login', request, {
    headers: await csrfHeaders(),
  })
  return data
}

export async function loginWithGoogle(request: GoogleLoginRequest): Promise<LoginResponse> {
  const { data } = await sessionClient.post<LoginResponse>('/auth/google', request, {
    headers: await csrfHeaders(),
  })
  return data
}

export function refresh(): Promise<TokenPair> {
  return refreshTokens()
}

export async function me(): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me')
  return toUser(data)
}

export async function logout(): Promise<void> {
  await sessionClient.post('/auth/logout', undefined, { headers: await csrfHeaders() })
}
