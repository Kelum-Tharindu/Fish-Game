import type { User } from '../types'

type RawUser = Pick<User, 'id' | 'username' | 'role'> & Partial<Omit<User, 'id' | 'username' | 'role'>>

export function toUser(raw: RawUser): User {
  return {
    id: raw.id,
    username: raw.username,
    role: raw.role,
    displayName: raw.displayName?.trim() ? raw.displayName : raw.username,
    email: raw.email ?? null,
    avatar: raw.avatar ?? null,
    googleAccount: raw.googleAccount ?? false,
  }
}
