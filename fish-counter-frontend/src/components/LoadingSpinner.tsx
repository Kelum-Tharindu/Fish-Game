interface LoadingSpinnerProps {
  label?: string
  /** Compact variant for inline use inside buttons. */
  inline?: boolean
}

/** Accessible loading indicator. Plain CSS ring, so it works with reduced motion. */
export default function LoadingSpinner({ label = 'Loading…', inline = false }: LoadingSpinnerProps) {
  const ring = (
    <span
      aria-hidden="true"
      className={`inline-block animate-spin-slow rounded-full border-turquoise/30 border-t-turquoise ${
        inline ? 'size-5 border-2' : 'size-12 border-4'
      }`}
    />
  )

  if (inline) {
    return (
      <span role="status" className="inline-flex items-center gap-2">
        {ring}
        <span>{label}</span>
      </span>
    )
  }

  return (
    <div role="status" className="flex flex-col items-center justify-center gap-4 py-16 text-mist">
      {ring}
      <span className="text-lg font-semibold">{label}</span>
    </div>
  )
}
