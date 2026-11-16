import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeAvatar, updateProfile, uploadAvatar } from '../../api/playerApi'
import { httpError, testUser } from '../../testUtils'
import type { User } from '../../types'
import { resizeToSquareJpeg } from '../../utils/imageResize'
import ProfileEditor from './ProfileEditor'

vi.mock('../../api/playerApi')
vi.mock('../../utils/imageResize', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/imageResize')>()),
  resizeToSquareJpeg: vi.fn(),
}))

const googleUser: User = {
  ...testUser,
  username: 'dana_diver',
  displayName: 'Dana Diver',
  email: 'dana@example.com',
  googleAccount: true,
  avatar: 'https://lh3.googleusercontent.com/a/photo',
}

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'me.png', { type: 'image/png' })

function setup(user: User = testUser) {
  const onUserChange = vi.fn()
  render(<ProfileEditor user={user} onUserChange={onUserChange} />)
  return { onUserChange, photoInput: screen.getByLabelText('Choose a profile photo') as HTMLInputElement }
}

beforeEach(() => {
  vi.mocked(updateProfile).mockReset()
  vi.mocked(uploadAvatar).mockReset()
  vi.mocked(removeAvatar).mockReset()
  vi.mocked(resizeToSquareJpeg).mockReset()
})

describe('ProfileEditor - details', () => {
  it('shows the editable display name and the fixed login name', () => {
    setup()
    expect(screen.getByLabelText('Display name')).toHaveValue('fish_player')
    expect(screen.getByText('Your login name - it cannot be changed.')).toBeInTheDocument()
    expect(screen.getByText('Username & password')).toBeInTheDocument()
  })

  it('shows the Google sign-in method and e-mail for Google players', () => {
    setup(googleUser)
    expect(screen.getByText('Google')).toBeInTheDocument()
    expect(screen.getByText('dana@example.com')).toBeInTheDocument()
  })

  it('only enables Save once the name changed, then saves and reports it', async () => {
    const user = userEvent.setup()
    const updated = { ...testUser, displayName: 'Captain Fin' }
    vi.mocked(updateProfile).mockResolvedValue(updated)
    const { onUserChange } = setup()
    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()

    await user.clear(screen.getByLabelText('Display name'))
    await user.type(screen.getByLabelText('Display name'), '  Captain Fin ')
    expect(save).toBeEnabled()
    await user.click(save)

    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith('Captain Fin'))           
    expect(onUserChange).toHaveBeenCalledWith(updated)
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()               
  })

  it('refuses a blank name without calling the server', async () => {
    const user = userEvent.setup()
    setup()
    await user.clear(screen.getByLabelText('Display name'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Enter a display name.')).toBeInTheDocument()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('refuses a name over 50 characters', async () => {
    const user = userEvent.setup()
    setup()
    const input = screen.getByLabelText('Display name')
    await user.clear(input)
    await user.type(input, 'x'.repeat(51))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText(/at most 50 characters/i)).toBeInTheDocument()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('shows the server error when saving fails and keeps the form editable', async () => {
    const user = userEvent.setup()
    vi.mocked(updateProfile).mockRejectedValue(httpError(400, 'Display name must not be blank'))
    const { onUserChange } = setup()
    await user.type(screen.getByLabelText('Display name'), '!')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid|blank|check/i)
    expect(onUserChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })
})

describe('ProfileEditor - photo', () => {
  it('shrinks the chosen image, uploads the result and updates the user', async () => {
    const user = userEvent.setup()
    const resized = new File(['jpeg'], 'avatar.jpg', { type: 'image/jpeg' })
    const updated = { ...testUser, avatar: 'data:image/jpeg;base64,AAAA' }
    vi.mocked(resizeToSquareJpeg).mockResolvedValue(resized)
    vi.mocked(uploadAvatar).mockResolvedValue(updated)
    const { onUserChange, photoInput } = setup()
    const original = png()

    await user.upload(photoInput, original)

    await waitFor(() => expect(uploadAvatar).toHaveBeenCalledWith(resized, 'avatar.jpg'))
    expect(resizeToSquareJpeg).toHaveBeenCalledWith(original)
    expect(onUserChange).toHaveBeenCalledWith(updated)
    expect(await screen.findByText('Photo updated.')).toBeInTheDocument()
  })

  it('rejects a non-image file before doing any work', async () => {
    const user = userEvent.setup({ applyAccept: false })                                      
    const { photoInput } = setup()

    await user.upload(photoInput, new File(['<svg/>'], 'evil.svg', { type: 'image/svg+xml' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/PNG, JPEG or WebP/)
    expect(resizeToSquareJpeg).not.toHaveBeenCalled()
    expect(uploadAvatar).not.toHaveBeenCalled()
  })

  it('reports an image the browser cannot process', async () => {
    const user = userEvent.setup()
    vi.mocked(resizeToSquareJpeg).mockRejectedValue(new Error('That image could not be made small enough. Try a different one.'))
    const { photoInput } = setup()

    await user.upload(photoInput, png())

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be made small enough/)
    expect(uploadAvatar).not.toHaveBeenCalled()
  })

  it('reports a server rejection (413) with the readable message', async () => {
    const user = userEvent.setup()
    vi.mocked(resizeToSquareJpeg).mockResolvedValue(new File(['x'], 'avatar.jpg', { type: 'image/jpeg' }))
    vi.mocked(uploadAvatar).mockRejectedValue(httpError(413, 'Photo is too large (256 KB at most)'))
    const { onUserChange, photoInput } = setup()

    await user.upload(photoInput, png())

    expect(await screen.findByRole('alert')).toHaveTextContent(/too large/i)
    expect(onUserChange).not.toHaveBeenCalled()
  })

  it('offers "Remove photo" only for an uploaded photo, not for a Google picture', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<ProfileEditor user={googleUser} onUserChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()
    unmount()

    const uploaded = { ...testUser, avatar: 'data:image/jpeg;base64,AAAA' }
    const reverted = { ...testUser, avatar: null }
    vi.mocked(removeAvatar).mockResolvedValue(reverted)
    const onUserChange = vi.fn()
    render(<ProfileEditor user={uploaded} onUserChange={onUserChange} />)

    await user.click(screen.getByRole('button', { name: 'Remove photo' }))

    await waitFor(() => expect(removeAvatar).toHaveBeenCalledTimes(1))
    expect(onUserChange).toHaveBeenCalledWith(reverted)
    expect(await screen.findByText('Photo removed.')).toBeInTheDocument()
  })

  it('"Change photo" opens the hidden file picker', async () => {
    const user = userEvent.setup()
    const { photoInput } = setup()
    const click = vi.spyOn(photoInput, 'click')

    await user.click(screen.getByRole('button', { name: /change photo/i }))

    expect(click).toHaveBeenCalled()
    expect(photoInput).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp')
  })
})
