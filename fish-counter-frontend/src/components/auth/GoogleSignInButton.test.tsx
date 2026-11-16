import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadGoogleIdentity } from '../../api/googleIdentity'
import GoogleSignInButton from './GoogleSignInButton'

vi.mock('../../api/googleIdentity')

function fakeGoogle() {
  const api = {
    initialize: vi.fn(),
    renderButton: vi.fn((parent: HTMLElement) => {
      parent.innerHTML = '<div data-testid="gis-rendered">Sign in with Google</div>'
    }),
  }
  vi.mocked(loadGoogleIdentity).mockResolvedValue(api)
  return api
}

beforeEach(() => {
  vi.mocked(loadGoogleIdentity).mockReset()
})

describe('GoogleSignInButton', () => {
  it('initialises Google with the public client id and renders the official button', async () => {
    const google = fakeGoogle()
    render(<GoogleSignInButton clientId="client-123.apps.googleusercontent.com" onCredential={vi.fn()} text="signup_with" />)

    expect(await screen.findByTestId('gis-rendered')).toBeInTheDocument()
    expect(google.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'client-123.apps.googleusercontent.com', auto_select: false }),
    )
    expect(google.renderButton).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ text: 'signup_with' }))
  })

  it('hands the Google ID token to the caller', async () => {
    const google = fakeGoogle()
    const onCredential = vi.fn()
    render(<GoogleSignInButton clientId="client-123" onCredential={onCredential} />)
    await waitFor(() => expect(google.initialize).toHaveBeenCalled())

    google.initialize.mock.calls[0][0].callback({ credential: 'the-id-token' })

    expect(onCredential).toHaveBeenCalledWith('the-id-token')
  })

  it('ignores a callback without a credential', async () => {
    const google = fakeGoogle()
    const onCredential = vi.fn()
    render(<GoogleSignInButton clientId="client-123" onCredential={onCredential} />)
    await waitFor(() => expect(google.initialize).toHaveBeenCalled())

    google.initialize.mock.calls[0][0].callback({ credential: '' })

    expect(onCredential).not.toHaveBeenCalled()
  })

  it('shows the "or" divider only when enabled and asked for', async () => {
    fakeGoogle()
    const { container } = render(<GoogleSignInButton clientId="client-123" onCredential={vi.fn()} divider />)
    expect(container).toHaveTextContent('or')
    await screen.findByTestId('gis-rendered')
  })

  it('does nothing (and never loads Google) when no client id is configured', () => {
    render(<GoogleSignInButton clientId="" onCredential={vi.fn()} divider />)

    expect(loadGoogleIdentity).not.toHaveBeenCalled()
    expect(screen.queryByTestId('google-button')).not.toBeInTheDocument()
    expect(screen.queryByText('or')).not.toBeInTheDocument()
  })

  it('tells the player when the Google script cannot be loaded', async () => {
    vi.mocked(loadGoogleIdentity).mockRejectedValue(new Error('blocked'))
    render(<GoogleSignInButton clientId="client-123" onCredential={vi.fn()} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i)
  })
})
