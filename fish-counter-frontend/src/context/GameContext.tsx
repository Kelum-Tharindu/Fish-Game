/* eslint-disable react-refresh/only-export-components -- context module exports a provider and its hook together */
import { createContext, useContext, type ReactNode } from 'react'
import type { GameApi } from '../api/gameApi'
import { useGameController, type GameController } from '../events/useGameController'

export const GameContext = createContext<GameController | null>(null)

/**
 * Makes the event-driven game controller (reducer state + action handlers)
 * available to the Dashboard, Difficulty, Game, Recovery and Result pages, so
 * they all render the same server-synchronised game.
 *
 * Mount it with `key={user.id}`: a different player gets a brand-new game
 * state, and logging out discards everything without any reset code.
 */
export function GameProvider({ children, api }: { children: ReactNode; api?: GameApi }) {
  const controller = useGameController(api)
  return <GameContext value={controller}>{children}</GameContext>
}

export function useGame(): GameController {
  const context = useContext(GameContext)
  if (!context) throw new Error('useGame must be used inside <GameProvider>')
  return context
}
