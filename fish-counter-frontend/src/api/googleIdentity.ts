/**
 * Loads Google Identity Services (GIS) on demand. GIS shows the Google account
 * chooser and hands this app a signed ID token; the token is then sent to the
 * backend (`POST /auth/google`), which verifies it. Nothing here is trusted by
 * itself and no Google secret is involved (only the public client id).
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client'

/** The small part of the GIS API this app uses. */
export interface GoogleCredentialResponse {
  credential: string
}

export interface GoogleButtonOptions {
  type?: 'standard'
  theme?: 'outline' | 'filled_blue' | 'filled_black'
  size?: 'large' | 'medium' | 'small'
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
  shape?: 'rectangular' | 'pill'
  logo_alignment?: 'left' | 'center'
  width?: number
  locale?: string
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
    use_fedcm_for_prompt?: boolean
  }): void
  renderButton(parent: HTMLElement, options: GoogleButtonOptions): void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } }
  }
}

let loading: Promise<GoogleAccountsId> | null = null

/** Resolves with `google.accounts.id` once the script is loaded (cached after the first call). */
export function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  const ready = window.google?.accounts.id
  if (ready) return Promise.resolve(ready)
  if (loading) return loading

  loading = new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => {
      const api = window.google?.accounts.id
      if (api) resolve(api)
      else reject(new Error('Google Identity Services did not initialise'))
    }
    script.onerror = () => reject(new Error('Google Identity Services could not be loaded'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    // Allow another attempt later (e.g. after the network or an ad blocker is fixed).
    loading = null
    document.querySelector(`script[src="${GIS_SRC}"]`)?.remove()
    throw error
  })
  return loading
}
