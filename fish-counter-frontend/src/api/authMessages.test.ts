import { describe, expect, it } from 'vitest'
import { googleSignInMessage } from './authMessages'
import { httpError, networkError } from '../testUtils'

describe('googleSignInMessage', () => {
  it('explains a rejected token, an unverified e-mail and a missing server setup', () => {
    expect(googleSignInMessage(httpError(401, 'Invalid Google sign-in token'))).toBe('Google sign-in failed. Please try again.')
    expect(googleSignInMessage(httpError(401, 'Your Google account must have a verified e-mail address'))).toMatch(/verified e-mail/)
    expect(googleSignInMessage(httpError(503, 'Google sign-in is not configured on the server'))).toMatch(/not set up on the server/)
    expect(googleSignInMessage(httpError(403))).toMatch(/security check/i)
    expect(googleSignInMessage(httpError(409))).toMatch(/try again/i)
  })

  it('falls back to the normalised message for network problems', () => {
    expect(googleSignInMessage(networkError())).toBe('Cannot reach the server.')
  })
})
