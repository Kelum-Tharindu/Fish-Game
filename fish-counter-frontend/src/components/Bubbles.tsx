/** Fixed positions so rendering stays deterministic (no Math.random in render). */
const BUBBLES = [
  { left: '4%', size: 14, delay: '0s', duration: '17s' },
  { left: '11%', size: 26, delay: '5s', duration: '21s' },
  { left: '19%', size: 10, delay: '9s', duration: '15s' },
  { left: '28%', size: 20, delay: '2s', duration: '19s' },
  { left: '37%', size: 12, delay: '12s', duration: '16s' },
  { left: '46%', size: 30, delay: '7s', duration: '24s' },
  { left: '55%', size: 16, delay: '1s', duration: '18s' },
  { left: '63%', size: 22, delay: '10s', duration: '20s' },
  { left: '72%', size: 11, delay: '4s', duration: '14s' },
  { left: '81%', size: 24, delay: '13s', duration: '22s' },
  { left: '89%', size: 15, delay: '6s', duration: '17s' },
  { left: '95%', size: 9, delay: '3s', duration: '15s' },
]

/**
 * Decorative rising bubbles. `calm` switches them off entirely, which the game
 * and recovery screens use so nothing drifts across a timed puzzle.
 * Hidden from assistive tech; reduced-motion is handled in index.css.
 */
export default function Bubbles({ calm = false }: { calm?: boolean }) {
  if (calm) return null
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {BUBBLES.map((bubble) => (
        <span
          key={bubble.left}
          className="absolute -bottom-10 animate-bubble rounded-full border border-foam/30 bg-foam/10"
          style={{
            left: bubble.left,
            width: bubble.size,
            height: bubble.size,
            animationDelay: bubble.delay,
            animationDuration: bubble.duration,
          }}
        />
      ))}
    </div>
  )
}
