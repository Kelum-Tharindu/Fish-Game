import { toApiError } from './axios'

/** Player-facing wording for a failed "Continue with Google" attempt. */
export function googleSignInMessage(error: unknown): string {
  const failure = toApiError(error)
  switch (failure.status) {
    case 401:
      return failure.serverMessage?.includes('verified e-mail')
        ? 'Your Google account needs a verified e-mail address.'
        : 'Google sign-in failed. Please try again.'
    case 403:
      return 'The security check failed. Please reload the page and try again.'
    case 409:
      return 'Google sign-in was interrupted. Please try again.'
    case 503:
      return 'Google sign-in is not set up on the server yet.'
    default:
      return failure.message
  }
}
