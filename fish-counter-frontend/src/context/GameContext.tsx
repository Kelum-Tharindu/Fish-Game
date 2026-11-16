
import { createContext, useContext, type ReactNode } from 'react'
import type { GameApi } from '../api/gameApi'
import { useGameController, type GameController } from '../events/useGameController'

export const GameContext = createContext<GameController | null>(null)

export function GameProvider({ children, api }: { children: ReactNode; api?: GameApi }) {
  const controller = useGameController(api)
  return <GameContext value={controller}>{children}</GameContext>
}

export function useGame(): GameController {
  const context = useContext(GameContext)
  if (!context) throw new Error('useGame must be used inside <GameProvider>')
  return context
}
