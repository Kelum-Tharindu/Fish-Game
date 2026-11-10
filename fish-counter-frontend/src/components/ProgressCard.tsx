import { formatPoints } from '../format'
import { DIFFICULTY_THEME } from '../theme/difficulty'
import type { Difficulty, DifficultyProgress } from '../types'

interface ProgressCardProps {
  difficulty: Difficulty
  /** The server's progress for this difficulty; undefined when never played. */
  progress?: DifficultyProgress
}

/** One difficulty's highest level and total score, with its scene picture. */
export default function ProgressCard({ difficulty, progress }: ProgressCardProps) {
  const theme = DIFFICULTY_THEME[difficulty]
  const Icon = theme.icon

  return (
    <li className={`card group overflow-hidden !p-0 transition hover:-translate-y-1 ${theme.ring}`}>
      <div className="relative h-24 overflow-hidden">
        <img
          src={theme.image}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="size-full object-cover object-right transition duration-500 group-hover:scale-105"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-abyss/80 via-transparent to-transparent" />
        <span className={`badge absolute top-3 left-3 backdrop-blur-sm ${theme.badge}`}>
          <Icon aria-hidden="true" className="size-3.5" />
          {difficulty}
        </span>
      </div>
      <dl className="space-y-2 px-5 pt-2 pb-5">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-mist">Highest level</dt>
          <dd className="font-display text-2xl font-bold tabular-nums">{progress?.highestLevel ?? 0}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-mist">Total score</dt>
          <dd className="font-display text-2xl font-bold text-gold tabular-nums">
            {formatPoints(progress?.totalScore ?? 0)}
          </dd>
        </div>
        {!progress && <p className="pt-1 text-sm text-mist">Not started yet</p>}
      </dl>
    </li>
  )
}
