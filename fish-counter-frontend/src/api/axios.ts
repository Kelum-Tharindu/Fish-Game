/**
 * HTTP infrastructure shared by every API service.
 *
 * Responsibilities (and nothing else):
 *  - the base URL (read once from the Vite environment),
 *  - the in-memory token store,
 *  - three preconfigured Axios clients,
 *  - bearer-token injection + single-flight refresh + one retry on 401,
 *  - normalisation of every failure into an `ApiError`.
 *
 * Pages and components never import Axios; they call the API services, which
 * import the clients from here. That keeps authentication details in one place.
 */
import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { ApiErrorBody, TokenPair } from '../types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL

if (!API_BASE_URL) {
  throw new Error(
    'VITE_API_BASE_URL is not set. Copy .env.example to .env and restart the dev server.',
  )
}

/* ------------------------------------------------------------ ApiError */

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'cancelled'

/** The single error type thrown by every function in `src/api`. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  /** HTTP status, or null when no response was received. */
  readonly status: number | null
  /** The `message` field of the backend error body, when present. */
  readonly serverMessage: string | null
  /** Server clock at the time of the error, when the body carried one. */
  readonly timestamp: string | null

  constructor(init: {
    kind: ApiErrorKind
    status: number | null
    message: string
    serverMessage?: string | null
    timestamp?: string | null
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.kind = init.kind
    this.status = init.status
    this.serverMessage = init.serverMessage ?? null
    this.timestamp = init.timestamp ?? null
  }

  /** True when no usable response arrived, so the request outcome is unknown. */
  get isOutcomeUncertain(): boolean {
    return this.kind === 'network' || this.kind === 'timeout'
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** Player-facing wording for an HTTP status (exported for test fixtures). */
export function friendlyMessage(status: number, serverMessage: string | null): string {
  switch (status) {
    case 400:
      return serverMessage && serverMessage !== 'Invalid request'
        ? serverMessage
        : 'Some of the information was not valid. Please check it and try again.'
    case 401:
      return 'Your session is no longer valid. Please sign in again.'
    case 403:
      return 'The server refused this request (access denied or an expired security token). Please reload the page and try again.'
    case 404:
      return serverMessage ?? 'We could not find what you were looking for.'
    case 409:
      return serverMessage ?? 'That action conflicts with the current game state.'
    case 502:
      return 'The fish puzzle service is unavailable right now. Please try again in a moment.'
    default:
      return status >= 500
        ? 'Something went wrong on the server. Please try again.'
        : (serverMessage ?? `The request failed (HTTP ${status}).`)
  }
}

/**
 * Converts anything thrown by Axios (or already normalised) into an ApiError.
 * Not every failure has a JSON `message`: security-filter errors may be empty,
 * HTML or Spring's default error shape, so every field is read defensively.
 */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error

  if (axios.isCancel(error)) {
    return new ApiError({ kind: 'cancelled', status: null, message: 'The request was cancelled.' })
  }

  if (axios.isAxiosError(error)) {
    const response = error.response
    if (!response) {
      if (error.code === AxiosError.ECONNABORTED || error.code === AxiosError.ETIMEDOUT) {
        return new ApiError({
          kind: 'timeout',
          status: null,
          message: 'The server took too long to respond. Please try again.',
        })
      }
      return new ApiError({
        kind: 'network',
        status: null,
        message: 'Cannot reach the server. Check your connection and that the backend is running.',
      })
    }
    const body: unknown = response.data
    const parsed: ApiErrorBody =
      body !== null && typeof body === 'object' ? (body as ApiErrorBody) : {}
    const serverMessage =
      typeof parsed.message === 'string' && parsed.message.trim() ? parsed.message : null
    return new ApiError({
      kind: 'http',
      status: response.status,
      message: friendlyMessage(response.status, serverMessage),
      serverMessage,
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : null,
    })
  }

  return new ApiError({
    kind: 'network',
    status: null,
    message: error instanceof Error ? error.message : 'An unexpected error occurred.',
  })
}

/* ---------------------------------------------------------- Token store */

interface StoredTokens {
  accessToken: string
  refreshToken: string
}

/**
 * Centralised token manager. Tokens live only in this module's memory:
 * they are never written to localStorage / sessionStorage, never logged and
 * never rendered. The trade-off is that a full page reload requires signing in
 * again; the player's game progress is safe because it is stored server-side.
 * (Silent re-login would need an HttpOnly refresh cookie issued by the backend.)
 */
let tokens: StoredTokens | null = null

export const tokenStore = {
  getAccessToken: (): string | null => tokens?.accessToken ?? null,
  getRefreshToken: (): string | null => tokens?.refreshToken ?? null,
  hasSession: (): boolean => tokens !== null,
  /** Replaces BOTH tokens in one assignment so they can never be mismatched. */
  set(pair: Pick<TokenPair, 'accessToken' | 'refreshToken'>): void {
    tokens = { accessToken: pair.accessToken, refreshToken: pair.refreshToken }
  },
  clear(): void {
    tokens = null
  },
}

type AuthFailureListener = () => void
const authFailureListeners = new Set<AuthFailureListener>()

/** Registers a callback fired when the session can no longer be renewed. */
export function onAuthFailure(listener: AuthFailureListener): () => void {
  authFailureListeners.add(listener)
  return () => {
    authFailureListeners.delete(listener)
  }
}

function notifyAuthFailure(): void {
  tokenStore.clear()
  authFailureListeners.forEach((listener) => listener())
}

/* -------------------------------------------------------------- Clients */

const baseConfig = {
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
}

/**
 * CSRF + session-cookie flow (csrf, register, login, logout).
 * `withCredentials` lets the browser keep the JSESSIONID cookie. This client
 * never carries an Authorization header: the backend routes any request that
 * has one through the stateless bearer chain, which ignores the session.
 */
export const sessionClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: true })

/** Refresh-token exchange. Deliberately no bearer header and no cookies. */
export const refreshClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: false })

/** Protected endpoints: JWT bearer authentication. */
export const apiClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: false })

/* ---------------------------------------------------- Single-flight refresh */

let refreshInFlight: Promise<TokenPair> | null = null

/**
 * Exchanges the stored refresh token for a new pair.
 *
 * Refresh tokens rotate and are single-use, so concurrent callers must share
 * ONE request: whoever arrives while a refresh is running awaits the same
 * promise instead of burning the token a second time.
 */
export function refreshTokens(): Promise<TokenPair> {
  if (refreshInFlight) return refreshInFlight

  const refreshToken = tokenStore.getRefreshToken()
  if (!refreshToken) {
    return Promise.reject(
      new ApiError({ kind: 'http', status: 401, message: friendlyMessage(401, null) }),
    )
  }

  const request = refreshClient
    .post<TokenPair>('/auth/refresh', { refreshToken })
    .then((response) => {
      tokenStore.set(response.data)
      return response.data
    })
    .catch((error: unknown) => {
      throw toApiError(error)
    })
    .finally(() => {
      refreshInFlight = null
    })

  refreshInFlight = request
  return request
}

/** True when the server rejected the credentials, as opposed to being unreachable. */
function isCredentialRejection(error: ApiError): boolean {
  return error.status === 400 || error.status === 401 || error.status === 403
}

/* ---------------------------------------------------------- Interceptors */

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

apiClient.interceptors.request.use((config) => {
  const accessToken = tokenStore.getAccessToken()
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`)
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const original = axios.isAxiosError(error) ? (error.config as RetriableConfig | undefined) : undefined

    // Only a first 401 on a protected request earns a refresh + single retry.
    // `_retried` guarantees there can never be a refresh loop.
    if (axios.isAxiosError(error) && error.response?.status === 401 && original && !original._retried) {
      original._retried = true
      const usedHeader = original.headers.get('Authorization')
      const usedToken = typeof usedHeader === 'string' ? usedHeader.replace(/^Bearer /, '') : null

      try {
        // If another request already rotated the tokens while this one was in
        // flight, the current access token is newer than the one that failed:
        // skip the refresh (its refresh token is already spent) and just retry.
        if (tokenStore.getAccessToken() === usedToken || tokenStore.getAccessToken() === null) {
          await refreshTokens()
        }
      } catch (refreshError) {
        const failure = toApiError(refreshError)
        if (isCredentialRejection(failure)) notifyAuthFailure()
        throw failure
      }
      // The request interceptor attaches the new access token on this retry.
      return apiClient(original)
    }

    const failure = toApiError(error)
    // A 401 that survives a refresh + retry means the new token was rejected
    // too: stop pretending to be signed in rather than leaving a dead session.
    if (failure.status === 401 && original?._retried) notifyAuthFailure()
    throw failure
  },
)

sessionClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    throw toApiError(error)
  },
)

refreshClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    throw toApiError(error)
  },
)
