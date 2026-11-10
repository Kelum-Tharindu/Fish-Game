import type { Difficulty, LeaderboardPage, PlayerProfile, User } from '../types'
import { apiClient } from './axios'
import { toUser } from './userMapper'

/** GET /profile - identity, progress per difficulty and level-attempt history. */
export async function getProfile(): Promise<PlayerProfile> {
  const { data } = await apiClient.get<PlayerProfile>('/profile')
  return data
}

/** PUT /profile - change the display name (the login username never changes). */
export async function updateProfile(displayName: string): Promise<User> {
  const { data } = await apiClient.put<User>('/profile', { displayName })
  return toUser(data)
}

/**
 * PUT /profile/avatar (multipart, field "file") - the photo is stored in the
 * database. The browser sets the multipart boundary itself, so no Content-Type
 * header is given here.
 */
export async function uploadAvatar(file: Blob, filename = 'avatar.jpg'): Promise<User> {
  const form = new FormData()
  form.append('file', file, filename)
  const { data } = await apiClient.put<User>('/profile/avatar', form)
  return toUser(data)
}

/** DELETE /profile/avatar - removes the uploaded photo (a Google picture shows again). */
export async function removeAvatar(): Promise<User> {
  const { data } = await apiClient.delete<User>('/profile/avatar')
  return toUser(data)
}

/** GET /leaderboard/{difficulty}?page=&size= - ranks come from the backend. */
export async function getLeaderboard(
  difficulty: Difficulty,
  page = 0,
  size = 20,
): Promise<LeaderboardPage> {
  const { data } = await apiClient.get<LeaderboardPage>(`/leaderboard/${difficulty}`, {
    params: { page, size },
  })
  return data
}
