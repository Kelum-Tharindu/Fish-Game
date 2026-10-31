/**
 * Helpers for the server's absolute round deadlines.
 *
 * The backend serialises `Instant`s with up to 9 fractional digits
 * (e.g. 2026-11-01T12:00:30.123456Z) while JavaScript dates only guarantee
 * milliseconds. These helpers are for DISPLAY and scheduling only: the
 * original string is always what gets sent back to the server.
 */

export function parseInstant(deadlineAt: string): number {
  return Date.parse(deadlineAt.replace(/(\.\d{3})\d+/, '$1'))
}

/** Milliseconds left until the deadline (never negative). */
export function msUntil(deadlineAt: string, now: number = Date.now()): number {
  return Math.max(0, parseInstant(deadlineAt) - now)
}
