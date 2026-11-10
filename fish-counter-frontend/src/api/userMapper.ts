import type { User } from '../types'

/** A user payload as it may arrive from an older backend that predates profile editing. */
type RawUser = Pick<User, 'id' | 'username' | 'role'> & Partial<Omit<User, 'id' | 'username' | 'role'>>

/**
 * Fills the profile fields a backend without profile editing / Google sign-in
 * does not send, so the UI can rely on them. A current backend's values are
 * kept exactly as sent.
 */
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
