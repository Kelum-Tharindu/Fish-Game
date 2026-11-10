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

/**
 * Authentication endpoints.
 *
 * Registration, login and logout use the backend's session + CSRF flow (the
 * `sessionClient`: cookies on, never a bearer header). Everything after login
 * uses JWT bearer authentication through the `apiClient`.
 */

/** GET /auth/csrf - also creates the session cookie the CSRF token is bound to. */
export async function fetchCsrfToken(): Promise<CsrfToken> {
  const { data } = await sessionClient.get<CsrfToken>('/auth/csrf')
  return data
}

/**
 * A fresh CSRF token is fetched immediately before every state-changing
 * session request: login rotates the token, and a stale one yields a 403.
 */
async function csrfHeaders(): Promise<Record<string, string>> {
  const csrf = await fetchCsrfToken()
  return { [csrf.headerName || 'X-CSRF-TOKEN']: csrf.token }
}

/** POST /auth/register -> 201. Does NOT log the user in. */
export async function register(request: RegisterRequest): Promise<User> {
  const { data } = await sessionClient.post<User>('/auth/register', request, {
    headers: await csrfHeaders(),
  })
  return toUser(data)
}

/** POST /auth/login -> user + access/refresh token pair. */
export async function login(request: LoginRequest): Promise<LoginResponse> {
  const { data } = await sessionClient.post<LoginResponse>('/auth/login', request, {
    headers: await csrfHeaders(),
  })
  return data
}

/**
 * POST /auth/google -> same response as /auth/login.
 * The Google ID token is only a proof of identity for this one call; the backend
 * verifies it and answers with this app's own access/refresh tokens.
 */
export async function loginWithGoogle(request: GoogleLoginRequest): Promise<LoginResponse> {
  const { data } = await sessionClient.post<LoginResponse>('/auth/google', request, {
    headers: await csrfHeaders(),
  })
  return data
}

/** POST /auth/refresh - single-flight; rotates and stores both tokens. */
export function refresh(): Promise<TokenPair> {
  return refreshTokens()
}

/** GET /auth/me (bearer) - verifies the access token and returns the user. */
export async function me(): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me')
  return toUser(data)
}

/**
 * POST /auth/logout (session + fresh CSRF token) -> 204.
 * This ends the server SESSION only; previously issued JWTs are not revoked by
 * the backend, so the caller must also discard them locally.
 */
export async function logout(): Promise<void> {
  await sessionClient.post('/auth/logout', undefined, { headers: await csrfHeaders() })
}
