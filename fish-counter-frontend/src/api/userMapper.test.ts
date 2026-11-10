import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { me } from './authApi'
import { apiClient, tokenStore } from './axios'
import { toUser } from './userMapper'

describe('toUser (older backends without profile fields)', () => {
  it('fills the defaults so the UI never sees undefined', () => {
    expect(toUser({ id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })).toEqual({
      id: 1,
      username: 'fish_player',
      role: 'ROLE_PLAYER',
      displayName: 'fish_player',
      email: null,
      avatar: null,
      googleAccount: false,
    })
  })

  it('keeps everything a current backend sends', () => {
    const full = {
      id: 7,
      username: 'dana_diver',
      role: 'ROLE_PLAYER',
      displayName: 'Dana Diver',
      email: 'dana@example.com',
      avatar: 'data:image/jpeg;base64,AAAA',
      googleAccount: true,
    }
    expect(toUser(full)).toEqual(full)
  })

  it('treats a blank display name like a missing one', () => {
    expect(toUser({ id: 1, username: 'p', role: 'r', displayName: '   ' }).displayName).toBe('p')
  })
})

describe('GET /auth/me through an older backend', () => {
  let bearer: MockAdapter
  beforeEach(() => {
    bearer = new MockAdapter(apiClient)
    tokenStore.set({ accessToken: 'jwt', refreshToken: 'r' })
  })
  afterEach(() => {
    bearer.restore()
    tokenStore.clear()
  })

  it('still yields a complete user', async () => {
    bearer.onGet('/auth/me').reply(200, { id: 1, username: 'fish_player', role: 'ROLE_PLAYER' })
    expect((await me()).displayName).toBe('fish_player')
  })
})
