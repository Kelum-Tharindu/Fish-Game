import type { Difficulty, LeaderboardPage, PlayerProfile, User } from '../types'
import { apiClient } from './axios'
import { toUser } from './userMapper'

export async function getProfile(): Promise<PlayerProfile> {
  const { data } = await apiClient.get<PlayerProfile>('/profile')
  return data
}

export async function updateProfile(displayName: string): Promise<User> {
  const { data } = await apiClient.put<User>('/profile', { displayName })
  return toUser(data)
}

export async function uploadAvatar(file: Blob, filename = 'avatar.jpg'): Promise<User> {
  const form = new FormData()
  form.append('file', file, filename)
  const { data } = await apiClient.put<User>('/profile/avatar', form)
  return toUser(data)
}

export async function removeAvatar(): Promise<User> {
  const { data } = await apiClient.delete<User>('/profile/avatar')
  return toUser(data)
}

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
