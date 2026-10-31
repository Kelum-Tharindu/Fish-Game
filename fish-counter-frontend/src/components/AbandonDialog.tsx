import { useState } from 'react'
import { toApiError } from '../api/axios'
import { useGame } from '../context/GameContext'
import ConfirmDialog from './ConfirmDialog'

interface AbandonDialogProps {
  open: boolean
  onClose: () => void
  /** Called after the server confirmed the game is gone (204). */
  onAbandoned: () => void
}

/**
 * Confirmation before POST /game/abandon. Nothing is sent until the player
 * confirms, and the dialog stays open with the error if the request fails.
 */
export default function AbandonDialog({ open, onClose, onAbandoned }: AbandonDialogProps) {
  const { abandonGame } = useGame()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await abandonGame()
      onAbandoned()
    } catch (failure) {
      setError(toApiError(failure).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      title="Abandon this game?"
      description="Your progress on the current level will be lost and counted as a failed attempt. Levels you already completed stay unlocked."
      confirmLabel="Abandon game"
      cancelLabel="Keep playing"
      tone="danger"
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={() => {
        setError(null)
        onClose()
      }}
    />
  )
}
