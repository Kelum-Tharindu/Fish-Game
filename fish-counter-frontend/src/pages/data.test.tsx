import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getLeaderboard, getProfile } from '../api/playerApi'
import Navbar from '../components/Navbar'
import { httpError, makeFakeApi, makeGame, renderApp, testUser } from '../testUtils'
import type { LeaderboardPage, PlayerProfile } from '../types'
import Difficulty from './Difficulty'
import Leaderboard from './Leaderboard'
import Profile from './Profile'

vi.mock('../api/playerApi')

const board = (overrides: Partial<LeaderboardPage> = {}): LeaderboardPage => ({
  difficulty: 'EASY',
  entries: [],
  page: 0,
  totalPages: 0,
  totalEntries: 0,
  ...overrides,
})

beforeEach(() => {
  vi.mocked(getLeaderboard).mockReset()
  vi.mocked(getProfile).mockReset()
})

describe('Leaderboard page', () => {
  it('shows an empty state when nobody has scored', async () => {
    vi.mocked(getLeaderboard).mockResolvedValue(board())
    renderApp(<Leaderboard />)

    expect(screen.getByRole('status')).toHaveTextContent(/loading rankings/i)
    expect(await screen.findByText(/no scores on the easy board yet/i)).toBeInTheDocument()
  })

  it('renders backend ranks and highlights the current player', async () => {
    vi.mocked(getLeaderboard).mockResolvedValue(
      board({
        entries: [
          { rank: 1, username: 'fish_player', displayName: 'Captain Fin', highestLevel: 4, totalScore: 1250 },
          { rank: 2, username: 'other', displayName: 'other', highestLevel: 2, totalScore: 640 },
        ],
        totalPages: 1,
        totalEntries: 2,
      }),
    )
    renderApp(<Leaderboard />)

    const rows = await screen.findAllByRole('row')
    expect(rows).toHaveLength(3) // header + 2 entries
    // The board shows the display name; "You" is matched on the permanent username.
    expect(rows[1]).toHaveTextContent('Captain Fin')
    expect(rows[1]).toHaveTextContent('1,250')
    expect(rows[1]).toHaveTextContent('You')
    expect(within(screen.getByRole('navigation', { name: /leaderboard pages/i })).getByText(/page 1 of 1/i)).toBeInTheDocument()
  })

  it('switches difficulty tabs and paginates', async () => {
    const user = userEvent.setup()
    vi.mocked(getLeaderboard).mockResolvedValue(
      board({ entries: [{ rank: 1, username: 'a', displayName: 'a', highestLevel: 1, totalScore: 10 }], totalPages: 3, totalEntries: 25 }),
    )
    renderApp(<Leaderboard />)
    await screen.findByText('a')

    await user.click(screen.getByRole('button', { name: /next/i }))
    await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith('EASY', 1, 10))

    await user.click(screen.getByRole('tab', { name: 'Hard' }))
    await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith('HARD', 0, 10)) // back to page 1
    expect(screen.getByRole('tab', { name: 'Hard' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows an error with retry', async () => {
    const user = userEvent.setup()
    vi.mocked(getLeaderboard).mockRejectedValueOnce(httpError(500)).mockResolvedValue(board())
    renderApp(<Leaderboard />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText(/no scores/i)).toBeInTheDocument()
  })
})

describe('Profile page', () => {
  const profile = (overrides: Partial<PlayerProfile> = {}): PlayerProfile => ({
    id: 1,
    username: 'fish_player',
    displayName: 'fish_player',
    email: null,
    avatar: null,
    googleAccount: false,
    progress: [],
    history: [],
    ...overrides,
  })

  it('handles an empty profile (no progress, no history)', async () => {
    vi.mocked(getProfile).mockResolvedValue(profile())
    renderApp(<Profile />)

    expect(await screen.findByRole('heading', { name: 'fish_player' })).toBeInTheDocument()
    expect(screen.getByText(/no games played yet/i)).toBeInTheDocument()
    expect(screen.getByTestId('completed-count')).toHaveTextContent('0')
    expect(screen.getAllByText('Highest level')).toHaveLength(4) // all four difficulties, zeroed
  })

  it('lists history, counts attempts and tolerates a null endedAt', async () => {
    vi.mocked(getProfile).mockResolvedValue(
      profile({
        progress: [{ difficulty: 'EASY', highestLevel: 2, totalScore: 1250 }],
        history: [
          { difficulty: 'EASY', level: 3, status: 'IN_PROGRESS', livesLost: 0, score: 0, startedAt: '2026-11-01T12:10:00Z', endedAt: null },
          { difficulty: 'EASY', level: 2, status: 'COMPLETED', livesLost: 1, score: 650, startedAt: '2026-11-01T12:00:00Z', endedAt: '2026-11-01T12:02:00Z' },
          { difficulty: 'EASY', level: 2, status: 'FAILED', livesLost: 2, score: 0, startedAt: '2026-11-01T11:50:00Z', endedAt: '2026-11-01T11:51:00Z' },
        ],
      }),
    )
    renderApp(<Profile />)

    expect(await screen.findByText('In progress', { selector: 'td' })).toBeInTheDocument()
    expect(screen.getByText('2m 00s')).toBeInTheDocument()
    expect(screen.getByTestId('completed-count')).toHaveTextContent('1')
    expect(screen.getByTestId('failed-count')).toHaveTextContent('1')
    expect(screen.getByText('1,250')).toBeInTheDocument()
  })
})

describe('Difficulty page', () => {
  it('uses backend progress to offer only unlocked levels', async () => {
    vi.mocked(getProfile).mockResolvedValue({
      id: 1,
      username: 'fish_player',
      displayName: 'fish_player',
      email: null,
      avatar: null,
      googleAccount: false,
      progress: [{ difficulty: 'EASY', highestLevel: 2, totalScore: 800 }],
      history: [],
    })
    renderApp(<Difficulty />, { api: makeFakeApi() })

    const select = await screen.findByLabelText('Start at level')
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.value)
    expect(options).toEqual(['3', '2', '1']) // highest completed + 1, never beyond
    expect(screen.getAllByText(/not started yet/i).length).toBe(3) // other difficulties: only level 1
  })

  it('offers Resume or Abandon instead of silently replacing an active game (409)', async () => {
    const user = userEvent.setup()
    vi.mocked(getProfile).mockResolvedValue({
      id: 1,
      username: 'fish_player',
      displayName: 'fish_player',
      email: null,
      avatar: null,
      googleAccount: false,
      progress: [],
      history: [],
    })
    const abandonGame = vi.fn(() => Promise.resolve())
    const startGame = vi
      .fn()
      .mockRejectedValueOnce(httpError(409, 'An active game already exists'))
      .mockResolvedValueOnce(makeGame({ difficulty: 'HARD', currentLevel: 1, totalRounds: 1 }))
    renderApp(
      <Routes>
        <Route path="/" element={<Difficulty />} />
        <Route path="/game" element={<h1>Game page</h1>} />
      </Routes>,
      { api: makeFakeApi({ startGame, abandonGame }) },
    )

    await user.click(await screen.findByRole('button', { name: 'Play HARD' }))
    const dialog = await screen.findByRole('dialog', { name: /already have a game in progress/i })
    expect(startGame).toHaveBeenCalledTimes(1)

    await user.click(within(dialog).getByRole('button', { name: /abandon & start new/i }))

    await waitFor(() => expect(abandonGame).toHaveBeenCalledTimes(1))
    expect(startGame).toHaveBeenLastCalledWith('HARD', undefined)
    expect(await screen.findByRole('heading', { name: 'Game page' })).toBeInTheDocument()
  })
})

describe('Navbar (responsive menu)', () => {
  function renderNavbar(user: typeof testUser | null = testUser) {
    const logout = vi.fn(() => Promise.resolve(true))
    renderApp(
      <Routes>
        <Route path="*" element={<Navbar />} />
        <Route path="/login" element={<h1>Login page</h1>} />
      </Routes>,
      { user, auth: { logout } },
    )
    return logout
  }

  it('toggles the mobile menu with proper aria state', async () => {
    const user = userEvent.setup()
    renderNavbar()
    const toggle = screen.getByRole('button', { name: /open menu/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('mobile-menu')).toBeNull()

    await user.click(toggle)
    expect(screen.getByRole('button', { name: /close menu/i })).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('mobile-menu')).not.toBeNull()
  })

  it('shows login/register to visitors and player links to signed-in users', () => {
    renderNavbar(null)
    expect(screen.getAllByRole('link', { name: 'Register' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('logs out through the auth context and goes to the login page', async () => {
    const user = userEvent.setup()
    const logout = renderNavbar()

    await user.click(screen.getAllByRole('button', { name: /log out/i })[0])

    expect(logout).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument()
  })
})

