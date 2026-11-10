import { ChevronLeft, ChevronRight, Crown, Medal, Trophy } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { getLeaderboard } from '../api/playerApi'
import { useApiQuery } from '../api/useApiQuery'
import ErrorNotice from '../components/ErrorNotice'
import LoadingSpinner from '../components/LoadingSpinner'
import SceneBanner from '../components/SceneBanner'
import { useAuth } from '../context/AuthContext'
import { formatPoints } from '../format'
import { DIFFICULTIES, type Difficulty } from '../types'

const PAGE_SIZE = 10

/** Row tint for the podium places. */
const PODIUM_ROW: Record<number, string> = {
  1: 'bg-gold/10',
  2: 'bg-white/5',
  3: 'bg-[#d9915a]/10',
}

const TAB_LABEL: Record<Difficulty, string> = {
  EASY: 'Easy',
  MEDIUM: 'Medium',
  HARD: 'Hard',
  HARDEST: 'Hardest',
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <Crown aria-label="First place" className="size-5 text-gold" />
  if (rank === 2) return <Medal aria-label="Second place" className="size-5 text-mist" />
  if (rank === 3) return <Medal aria-label="Third place" className="size-5 text-[#d9915a]" />
  return null
}

export default function Leaderboard() {
  const { user } = useAuth()
  const [difficulty, setDifficulty] = useState<Difficulty>('EASY')
  const [page, setPage] = useState(0)

  const board = useApiQuery(`leaderboard:${difficulty}:${page}`, () =>
    getLeaderboard(difficulty, page, PAGE_SIZE),
  )

  function selectDifficulty(next: Difficulty) {
    setDifficulty(next)
    setPage(0)
  }

  // Roving arrow-key navigation between tabs, as expected for role="tablist".
  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const next = DIFFICULTIES[(index + step + DIFFICULTIES.length) % DIFFICULTIES.length]
    selectDifficulty(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  const data = board.data

  return (
    <div className="page max-w-4xl">
      <SceneBanner image="/images/leaderboard-banner.jpg">
        <h1 className="flex items-center gap-3 text-4xl sm:text-5xl">
          <Trophy aria-hidden="true" className="size-9 text-gold" />
          Leaderboard
        </h1>
        <p className="mt-2 max-w-sm text-lg text-mist">The best divers in each difficulty, ranked by total score.</p>
      </SceneBanner>

      <div role="tablist" aria-label="Difficulty" className="mt-6 flex flex-wrap gap-2">
        {DIFFICULTIES.map((name, index) => {
          const selected = name === difficulty
          return (
            <button
              key={name}
              id={`tab-${name}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="leaderboard-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectDifficulty(name)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={`btn ${selected ? 'btn-primary' : 'btn-secondary'}`}
            >
              {TAB_LABEL[name]}
            </button>
          )
        })}
      </div>

      <section
        id="leaderboard-panel"
        role="tabpanel"
        aria-labelledby={`tab-${difficulty}`}
        className="card mt-4 overflow-x-auto !p-0"
      >
        {board.loading ? (
          <LoadingSpinner label="Loading rankings…" />
        ) : board.error ? (
          <div className="p-5">
            <ErrorNotice message={board.error.message} onRetry={board.reload} />
          </div>
        ) : data && data.entries.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Trophy aria-hidden="true" className="mx-auto size-12 text-mist/50" />
            <p className="mt-3 text-xl font-extrabold">No scores on the {TAB_LABEL[difficulty]} board yet</p>
            <p className="mt-1 text-mist">Complete a level to claim the first place.</p>
          </div>
        ) : data ? (
          <table className="w-full min-w-96 text-left">
            <caption className="sr-only">
              {TAB_LABEL[difficulty]} leaderboard, page {data.page + 1} of {Math.max(data.totalPages, 1)}
            </caption>
            <thead className="border-b border-white/10 text-sm text-mist">
              <tr>
                <th scope="col" className="px-4 py-3 font-bold">Rank</th>
                <th scope="col" className="px-4 py-3 font-bold">Player</th>
                <th scope="col" className="px-4 py-3 text-right font-bold">Highest level</th>
                <th scope="col" className="px-4 py-3 text-right font-bold">Total score</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((entry) => {
                const isMe = entry.username === user?.username
                return (
                  <tr
                    key={`${entry.rank}-${entry.username}`}
                    className={`border-b border-white/5 transition last:border-0 hover:bg-white/5 ${
                      isMe ? 'bg-turquoise/10 shadow-[inset_4px_0_0_var(--color-turquoise)]' : (PODIUM_ROW[entry.rank] ?? '')
                    }`}
                  >
                    <td className="px-4 py-3 font-display text-lg font-bold tabular-nums">
                      <span className="inline-flex items-center gap-2">
                        {entry.rank}
                        <RankBadge rank={entry.rank} />
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold">
                      {entry.displayName || entry.username}
                      {isMe && <span className="badge ml-2 bg-turquoise/20 text-turquoise">You</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{entry.highestLevel}</td>
                    <td className="px-4 py-3 text-right font-display text-lg font-bold text-gold tabular-nums">
                      {formatPoints(entry.totalScore)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : null}
      </section>

      {data && data.totalPages > 0 && (
        <nav aria-label="Leaderboard pages" className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page <= 0 || board.loading}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
            Previous
          </button>
          <p className="text-center text-mist" aria-live="polite">
            Page {data.page + 1} of {data.totalPages} · {data.totalEntries}{' '}
            {data.totalEntries === 1 ? 'player' : 'players'}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page + 1 >= data.totalPages || board.loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </nav>
      )}
    </div>
  )
}
