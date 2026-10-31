import { CheckCircle2, CircleDashed, History, XCircle } from 'lucide-react'
import { getProfile } from '../api/playerApi'
import { useApiQuery } from '../api/useApiQuery'
import ErrorNotice from '../components/ErrorNotice'
import LoadingSpinner from '../components/LoadingSpinner'
import { formatDateTime, formatDuration, formatPoints } from '../format'
import { DIFFICULTIES, type AttemptStatus } from '../types'

const STATUS_VIEW: Record<AttemptStatus, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
  COMPLETED: { label: 'Completed', className: 'bg-turquoise/20 text-turquoise', Icon: CheckCircle2 },
  FAILED: { label: 'Failed', className: 'bg-coral/20 text-coral', Icon: XCircle },
  IN_PROGRESS: { label: 'In progress', className: 'bg-gold/20 text-gold', Icon: CircleDashed },
}

function StatusBadge({ status }: { status: AttemptStatus }) {
  const { label, className, Icon } = STATUS_VIEW[status]
  return (
    <span className={`badge ${className}`}>
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  )
}

export default function Profile() {
  const profile = useApiQuery('profile', getProfile)
  const data = profile.data

  if (profile.loading) {
    return (
      <div className="page">
        <LoadingSpinner label="Loading your profile…" />
      </div>
    )
  }
  if (profile.error || !data) {
    return (
      <div className="page mx-auto max-w-2xl">
        <ErrorNotice message={profile.error?.message ?? 'Profile unavailable.'} onRetry={profile.reload} />
      </div>
    )
  }

  const completed = data.history.filter((entry) => entry.status === 'COMPLETED').length
  const failed = data.history.filter((entry) => entry.status === 'FAILED').length

  return (
    <div className="page max-w-5xl">
      <header className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="grid size-16 place-items-center rounded-full bg-gradient-to-br from-turquoise to-ocean text-3xl font-black text-abyss"
        >
          {data.username.charAt(0).toUpperCase()}
        </div>
        <div>
          <h1 className="text-3xl sm:text-4xl">{data.username}</h1>
          <p className="text-mist">
            <span data-testid="completed-count">{completed}</span> completed ·{' '}
            <span data-testid="failed-count">{failed}</span> failed attempts
          </p>
        </div>
      </header>

      <section aria-labelledby="progress-heading" className="mt-10">
        <h2 id="progress-heading" className="text-2xl">
          Progress by difficulty
        </h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DIFFICULTIES.map((difficulty) => {
            const progress = data.progress.find((p) => p.difficulty === difficulty)
            return (
              <li key={difficulty} className="card">
                <p className="text-sm font-extrabold tracking-wide text-mist uppercase">{difficulty}</p>
                <p className="mt-3 text-mist">Highest level</p>
                <p className="text-3xl font-black tabular-nums">{progress?.highestLevel ?? 0}</p>
                <p className="mt-2 text-mist">Total score</p>
                <p className="text-2xl font-black text-gold tabular-nums">{formatPoints(progress?.totalScore ?? 0)}</p>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="history-heading" className="mt-12">
        <h2 id="history-heading" className="flex items-center gap-2 text-2xl">
          <History aria-hidden="true" className="size-6 text-mist" />
          Game history
        </h2>

        {data.history.length === 0 ? (
          <div className="card mt-4 py-12 text-center">
            <p className="text-xl font-extrabold">No games played yet</p>
            <p className="mt-1 text-mist">Your level attempts will appear here after your first dive.</p>
          </div>
        ) : (
          <div className="card mt-4 overflow-x-auto !p-0">
            <table className="w-full min-w-176 text-left">
              <caption className="sr-only">Level attempts, newest first</caption>
              <thead className="border-b border-white/10 text-sm text-mist">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">Difficulty</th>
                  <th scope="col" className="px-4 py-3 font-bold">Level</th>
                  <th scope="col" className="px-4 py-3 font-bold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">Lives lost</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">Score</th>
                  <th scope="col" className="px-4 py-3 font-bold">Started</th>
                  <th scope="col" className="px-4 py-3 font-bold">Duration</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((entry, index) => (
                  <tr key={`${entry.startedAt}-${index}`} className="border-b border-white/5 last:border-0">
                    <td className="px-4 py-3 font-bold">{entry.difficulty}</td>
                    <td className="px-4 py-3 tabular-nums">{entry.level}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{entry.livesLost}</td>
                    <td className="px-4 py-3 text-right font-bold text-gold tabular-nums">
                      {entry.status === 'COMPLETED' ? formatPoints(entry.score) : '-'}
                    </td>
                    <td className="px-4 py-3 text-mist">{formatDateTime(entry.startedAt)}</td>
                    <td className="px-4 py-3 text-mist">{formatDuration(entry.startedAt, entry.endedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
