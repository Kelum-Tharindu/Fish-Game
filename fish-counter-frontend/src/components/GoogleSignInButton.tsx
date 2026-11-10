import { useEffect, useRef, useState } from 'react'
import { loadGoogleIdentity } from '../api/googleIdentity'

interface GoogleSignInButtonProps {
  /** Called with the Google ID token after the player picks an account. */
  onCredential: (credential: string) => void
  /** Wording of Google's own button. */
  text?: 'signin_with' | 'signup_with' | 'continue_with'
  /** OAuth client id; defaults to VITE_GOOGLE_CLIENT_ID. Empty = feature off. */
  clientId?: string
  /** Draw an "or" divider above the button (only when Google sign-in is enabled). */
  divider?: boolean
}

const DEFAULT_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

/**
 * Google's official sign-in button. It renders nothing when no client id is
 * configured (in development a short hint explains how to enable it), so the
 * login and register forms keep working without Google.
 */
export default function GoogleSignInButton({
  onCredential,
  text = 'continue_with',
  clientId = DEFAULT_CLIENT_ID,
  divider = false,
}: GoogleSignInButtonProps) {
  const container = useRef<HTMLDivElement>(null)
  // Always call the latest handler without re-initialising Google's button.
  const handler = useRef(onCredential)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    handler.current = onCredential
  })

  useEffect(() => {
    if (!clientId) return
    const target = container.current
    if (!target) return
    let active = true

    loadGoogleIdentity().then(
      (google) => {
        if (!active) return
        google.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) handler.current(response.credential)
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        })
        target.replaceChildren()
        google.renderButton(target, {
          type: 'standard',
          theme: 'filled_blue',
          size: 'large',
          shape: 'pill',
          text,
          logo_alignment: 'left',
          // GIS draws a fixed-pixel button: fit the form column (its maximum is 400).
          width: Math.min(400, Math.max(200, Math.round(target.clientWidth || 320))),
        })
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
      target.replaceChildren()
    }
  }, [clientId, text])

  if (!clientId) {
    return import.meta.env.DEV ? (
      <p className="mt-6 rounded-2xl border border-dashed border-white/20 p-3 text-center text-sm text-mist">
        Google sign-in is off. Set <code className="text-gold">VITE_GOOGLE_CLIENT_ID</code> in{' '}
        <code className="text-gold">.env</code> to enable it.
      </p>
    ) : null
  }

  return (
    <div className="mt-6">
      {divider && (
        <div aria-hidden="true" className="mb-5 flex items-center gap-3 text-sm font-bold text-mist">
          <span className="h-px flex-1 bg-white/15" />
          or
          <span className="h-px flex-1 bg-white/15" />
        </div>
      )}
      <div ref={container} className="flex min-h-11 justify-center" data-testid="google-button" />
      {failed && (
        <p role="alert" className="field-error text-center">
          Google sign-in could not be loaded. Check your connection or ad blocker, then reload.
        </p>
      )}
    </div>
  )
}
