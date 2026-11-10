import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loginWithGoogle } from './authApi'
import { apiClient, sessionClient, tokenStore } from './axios'
import { removeAvatar, updateProfile, uploadAvatar } from './playerApi'

const USER = {
  id: 1,
  username: 'dana_diver',
  role: 'ROLE_PLAYER',
  displayName: 'Dana',
  email: 'dana@example.com',
  avatar: null,
  googleAccount: true,
}
const CSRF = { token: 'csrf-abc', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }

describe('Google login', () => {
  let session: MockAdapter

  beforeEach(() => {
    session = new MockAdapter(sessionClient)
    session.onGet('/auth/csrf').reply(200, CSRF)
    tokenStore.set({ accessToken: 'leftover', refreshToken: 'leftover' })
  })
  afterEach(() => {
    session.restore()
    tokenStore.clear()
  })

  it('POSTs the ID token with a fresh CSRF token, on the cookie session and without a bearer header', async () => {
    const response = { id: 1, username: 'dana_diver', role: 'ROLE_PLAYER', accessToken: 'a', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 900, refreshExpiresIn: 604800 }
    session.onPost('/auth/google').reply(200, response)

    const result = await loginWithGoogle({ credential: 'google-id-token' })

    expect(result).toEqual(response)
    expect(session.history.get[0].url).toBe('/auth/csrf') // fetched right before the POST
    const post = session.history.post[0]
    expect(JSON.parse(post.data)).toEqual({ credential: 'google-id-token' })
    expect(post.headers?.['X-CSRF-TOKEN']).toBe('csrf-abc')
    expect(post.withCredentials).toBe(true)
    expect(post.headers?.Authorization).toBeUndefined()
  })

  it('surfaces the server status (e.g. 503 when Google is not configured)', async () => {
    session.onPost('/auth/google').reply(503, { status: 503, message: 'Google sign-in is not configured on the server' })
    await expect(loginWithGoogle({ credential: 'x' })).rejects.toMatchObject({ status: 503 })
  })
})

describe('profile editing endpoints', () => {
  let mock: MockAdapter

  beforeEach(() => {
    mock = new MockAdapter(apiClient)
    tokenStore.set({ accessToken: 'jwt-123', refreshToken: 'refresh' })
  })
  afterEach(() => {
    mock.restore()
    tokenStore.clear()
  })

  it('PUT /profile sends only the display name with the bearer token', async () => {
    mock.onPut('/profile').reply(200, USER)

    const user = await updateProfile('Dana')

    expect(user).toEqual(USER)
    const request = mock.history.put[0]
    expect(JSON.parse(request.data)).toEqual({ displayName: 'Dana' })
    expect(request.headers?.Authorization).toBe('Bearer jwt-123')
  })

  it('PUT /profile/avatar sends multipart form data with the file in the "file" field', async () => {
    mock.onPut('/profile/avatar').reply(200, { ...USER, avatar: 'data:image/jpeg;base64,AAAA' })
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'me.jpg', { type: 'image/jpeg' })

    const user = await uploadAvatar(photo, 'avatar.jpg')

    expect(user.avatar).toBe('data:image/jpeg;base64,AAAA')
    const request = mock.history.put[0]
    expect(request.data).toBeInstanceOf(FormData)
    const sent = (request.data as FormData).get('file') as File
    expect(sent.name).toBe('avatar.jpg')
    expect(sent.type).toBe('image/jpeg')
    // No forced JSON type: the browser must be free to add the multipart boundary.
    expect(String(request.headers?.['Content-Type'] ?? '')).not.toMatch(/application\/json/)
    expect(request.headers?.Authorization).toBe('Bearer jwt-123')
  })

  it('DELETE /profile/avatar returns the updated user', async () => {
    mock.onDelete('/profile/avatar').reply(200, USER)
    expect(await removeAvatar()).toEqual(USER)
    expect(mock.history.delete[0].headers?.Authorization).toBe('Bearer jwt-123')
  })

  it('maps upload failures to readable errors (413 too large)', async () => {
    mock.onPut('/profile/avatar').reply(413, { status: 413, message: 'Photo is too large (256 KB at most)' })
    await expect(uploadAvatar(new Blob(['x']))).rejects.toMatchObject({ status: 413 })
  })
})
