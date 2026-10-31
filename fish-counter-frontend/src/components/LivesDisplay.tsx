import { Heart } from 'lucide-react'
import { motion } from 'motion/react'

interface LivesDisplayProps {
  /** Lives left, as reported by the server. */
  remaining: number
  /** Lives lost on this level, as reported by the server. */
  lost: number
  /** Increments each time the server reports a lost life; drives a one-off shake. */
  lossCount?: number
}

const MAX_ICONS = 10

/** Purely presentational: shows what it is given and computes no game rules. */
export default function LivesDisplay({ remaining, lost, lossCount = 0 }: LivesDisplayProps) {
  const compact = remaining + lost > MAX_ICONS
  const label = `${remaining} ${remaining === 1 ? 'life' : 'lives'} remaining`

  return (
    <motion.div
      // A new key replays the shake once per lost life.
      key={lossCount}
      initial={lossCount > 0 ? { x: -6 } : false}
      animate={{ x: 0 }}
      transition={{ type: 'spring', stiffness: 500, damping: 12 }}
      role="img"
      aria-label={label}
      className="flex items-center gap-1 rounded-2xl border border-white/10 bg-abyss/60 px-4 py-2"
    >
      {compact ? (
        <>
          <Heart aria-hidden="true" className="size-6 fill-coral text-coral" />
          <span className="text-xl font-black tabular-nums">× {remaining}</span>
        </>
      ) : (
        <>
          {Array.from({ length: remaining }, (_, i) => (
            <Heart key={`full-${i}`} aria-hidden="true" className="size-6 fill-coral text-coral" />
          ))}
          {Array.from({ length: lost }, (_, i) => (
            <Heart key={`lost-${i}`} aria-hidden="true" className="size-6 text-mist/40" />
          ))}
          {remaining === 0 && <span className="ml-1 text-sm font-bold text-coral">No lives left</span>}
        </>
      )}
    </motion.div>
  )
}
