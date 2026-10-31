import { AlertTriangle, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'

interface ErrorNoticeProps {
  message: string
  title?: string
  /** Only pass this where repeating the request is safe. */
  onRetry?: () => void
  retryLabel?: string
  children?: ReactNode
}

/** Friendly, announced error panel with an optional safe-retry action. */
export default function ErrorNotice({
  message,
  title = 'Something went wrong',
  onRetry,
  retryLabel = 'Try again',
  children,
}: ErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-3xl border border-coral/40 bg-coral/10 p-5 sm:flex-row sm:items-start"
    >
      <AlertTriangle aria-hidden="true" className="size-7 shrink-0 text-coral" />
      <div className="flex-1">
        <p className="text-lg font-extrabold text-foam">{title}</p>
        <p className="mt-1 text-mist">{message}</p>
        {(onRetry || children) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {onRetry && (
              <button type="button" className="btn btn-secondary" onClick={onRetry}>
                <RotateCw aria-hidden="true" className="size-4" />
                {retryLabel}
              </button>
            )}
            {children}
          </div>
        )}
      </div>
    </div>
  )
}
