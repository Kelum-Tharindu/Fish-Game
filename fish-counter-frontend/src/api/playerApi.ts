import type { Difficulty, LeaderboardPage, PlayerProfile } from '../types'
import { apiClient } from './axios'

/** GET /profile - progress per difficulty and level-attempt history. */
export async function getProfile(): Promise<PlayerProfile> {
  const { data } = await apiClient.get<PlayerProfile>('/profile')
  return data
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
