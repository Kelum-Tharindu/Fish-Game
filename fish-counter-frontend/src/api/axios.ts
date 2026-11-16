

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

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'cancelled'

export class ApiError extends Error {
  readonly kind: ApiErrorKind

  readonly status: number | null

  readonly serverMessage: string | null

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

  get isOutcomeUncertain(): boolean {
    return this.kind === 'network' || this.kind === 'timeout'
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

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

interface StoredTokens {
  accessToken: string
  refreshToken: string
}

let tokens: StoredTokens | null = null

export const tokenStore = {
  getAccessToken: (): string | null => tokens?.accessToken ?? null,
  getRefreshToken: (): string | null => tokens?.refreshToken ?? null,
  hasSession: (): boolean => tokens !== null,

  set(pair: Pick<TokenPair, 'accessToken' | 'refreshToken'>): void {
    tokens = { accessToken: pair.accessToken, refreshToken: pair.refreshToken }
  },
  clear(): void {
    tokens = null
  },
}

type AuthFailureListener = () => void
const authFailureListeners = new Set<AuthFailureListener>()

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

const baseConfig = {
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
}

export const sessionClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: true })

export const refreshClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: false })

export const apiClient: AxiosInstance = axios.create({ ...baseConfig, withCredentials: false })

let refreshInFlight: Promise<TokenPair> | null = null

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

function isCredentialRejection(error: ApiError): boolean {
  return error.status === 400 || error.status === 401 || error.status === 403
}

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

    if (axios.isAxiosError(error) && error.response?.status === 401 && original && !original._retried) {
      original._retried = true
      const usedHeader = original.headers.get('Authorization')
      const usedToken = typeof usedHeader === 'string' ? usedHeader.replace(/^Bearer /, '') : null

      try {

        if (tokenStore.getAccessToken() === usedToken || tokenStore.getAccessToken() === null) {
          await refreshTokens()
        }
      } catch (refreshError) {
        const failure = toApiError(refreshError)
        if (isCredentialRejection(failure)) notifyAuthFailure()
        throw failure
      }

      return apiClient(original)
    }

    const failure = toApiError(error)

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
