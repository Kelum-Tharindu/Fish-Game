import { parseInstant } from './events/deadline'

/** Points come from the backend; this only controls how they are displayed. */
export function formatPoints(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

export function formatDateTime(instant: string): string {
  return new Date(parseInstant(instant)).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

/** "2m 05s" between two instants; "In progress" while the attempt is still open. */
export function formatDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return 'In progress'
  const totalSeconds = Math.max(0, Math.round((parseInstant(endedAt) - parseInstant(startedAt)) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${totalSeconds}s`
}
