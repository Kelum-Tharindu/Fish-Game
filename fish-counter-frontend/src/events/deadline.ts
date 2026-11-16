

export function parseInstant(deadlineAt: string): number {
  return Date.parse(deadlineAt.replace(/(\.\d{3})\d+/, '$1'))
}

export function msUntil(deadlineAt: string, now: number = Date.now()): number {
  return Math.max(0, parseInstant(deadlineAt) - now)
}
