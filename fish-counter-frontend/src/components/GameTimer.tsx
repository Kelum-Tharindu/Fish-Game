import { Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { parseInstant } from '../events/deadline'

interface GameTimerProps {
  /** The server's absolute deadline (ISO-8601), exactly as issued. */
  deadlineAt: string | null
  /**
   * Fired ONCE per deadline when the countdown reaches zero, with that exact
   * deadline string. The timer only presents time; the backend decides what
   * an expired deadline means.
   */
  onExpire?: (deadlineAt: string) => void
}

const TICK_MS = 200
const ANNOUNCE_AT = [30, 20, 10, 5, 3, 2, 1]

/**
 * Countdown against a server deadline.
 *
 * Remaining time is always `deadline - Date.now()`, never a decrementing
 * counter, so throttled background tabs, slow renders and page reloads cannot
 * make it drift. It is keyed by the deadline: a new round mounts a fresh
 * countdown with its own one-shot expiry.
 */
export default function GameTimer({ deadlineAt, onExpire }: GameTimerProps) {
  if (!deadlineAt) {
    return (
      <div
        role="timer"
        aria-label="Time remaining"
        className="flex items-center gap-2 rounded-2xl border border-white/10 bg-abyss/60 px-4 py-2 text-mist"
      >
        <Timer aria-hidden="true" className="size-5" />
        <span className="text-2xl font-black tabular-nums">--</span>
      </div>
    )
  }
  return <Countdown key={deadlineAt} deadlineAt={deadlineAt} onExpire={onExpire} />
}

function Countdown({ deadlineAt, onExpire }: { deadlineAt: string; onExpire?: GameTimerProps['onExpire'] }) {
  const [now, setNow] = useState(() => Date.now())
  // Remaining time when this countdown started; the progress bar's reference.
  const [initialMs] = useState(() => Math.max(0, parseInstant(deadlineAt) - Date.now()))
  const firedFor = useRef<string | null>(null)
  const onExpireRef = useRef(onExpire)

  const remainingMs = Math.max(0, parseInstant(deadlineAt) - now)
  const expired = remainingMs === 0

  useEffect(() => {
    onExpireRef.current = onExpire
  })

  // One interval per countdown; cleared on unmount and as soon as it expires.
  // Strict Mode's mount-unmount-mount simply creates and clears it again.
  useEffect(() => {
    if (expired) return
    const tick = () => setNow(Date.now())
    const interval = setInterval(tick, TICK_MS)
    // Background tabs throttle timers; refresh immediately when visible again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [expired])

  // Event source: the clock. The ref makes the event fire exactly once per
  // deadline even if the effect re-runs (Strict Mode, re-renders).
  useEffect(() => {
    if (!expired || firedFor.current === deadlineAt) return
    firedFor.current = deadlineAt
    onExpireRef.current?.(deadlineAt)
  }, [expired, deadlineAt])

  const seconds = Math.ceil(remainingMs / 1000)
  const fraction = initialMs > 0 ? remainingMs / initialMs : 0
  const tone =
    fraction <= 0.2 ? 'text-coral' : fraction <= 0.5 ? 'text-gold' : 'text-turquoise'
  const barTone = fraction <= 0.2 ? 'bg-coral' : fraction <= 0.5 ? 'bg-gold' : 'bg-turquoise'

  // Announce only a few milestones so screen readers are not flooded.
  const milestone = ANNOUNCE_AT.filter((m) => seconds <= m).pop()
  const announcement = expired
    ? "Time's up"
    : milestone !== undefined
      ? `${milestone} seconds or less remaining`
      : ''

  return (
    <div
      role="timer"
      aria-label="Time remaining"
      className="min-w-32 rounded-2xl sm:min-w-40 border border-white/10 bg-abyss/60 px-4 py-2"
    >
      <div className={`flex items-center justify-between gap-3 ${tone}`}>
        <Timer aria-hidden="true" className="size-5" />
        <span className="text-2xl font-black tabular-nums" data-testid="timer-seconds">
          {seconds}s
        </span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full ${barTone}`}
          style={{ width: `${Math.round(fraction * 100)}%`, transition: 'width 200ms linear' }}
        />
      </div>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  )
}
