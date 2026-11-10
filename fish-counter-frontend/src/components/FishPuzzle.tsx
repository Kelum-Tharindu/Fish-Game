import { ImageOff, RotateCw } from 'lucide-react'
import { useState } from 'react'

interface FishPuzzleProps {
  /** HTTP URL or `data:` URI supplied by the backend. */
  image: string
  question: string
  /** Accessible description of the picture (the answer itself is never exposed). */
  imageLabel?: string
}

/**
 * Shows the puzzle picture and its question. Handles the three image states
 * (loading skeleton, loaded, failed with a reload action) and nothing else:
 * it owns no game state and makes no requests.
 */
export default function FishPuzzle({
  image,
  question,
  imageLabel = 'Underwater puzzle picture',
}: FishPuzzleProps) {
  return (
    <figure className="flex flex-col items-center gap-5">
      {/* Remounted per image so loading/failed state never leaks between rounds. */}
      <PuzzleImage key={image} image={image} label={imageLabel} />
      <figcaption className="text-center font-display text-2xl font-semibold text-foam sm:text-3xl">
        {question}
      </figcaption>
    </figure>
  )
}

function PuzzleImage({ image, label }: { image: string; label: string }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  return (
    <div className="relative flex min-h-56 w-full max-w-2xl items-center justify-center overflow-hidden rounded-3xl border-4 border-white/10 bg-abyss/80 p-2 shadow-[inset_0_0_40px_rgb(0_0_0_/_0.5),0_10px_30px_-10px_rgb(47_139_255_/_0.35)] sm:min-h-72">
      {status === 'loading' && (
        <div
          role="status"
          aria-label="Loading puzzle picture"
          className="absolute inset-0 animate-pulse bg-white/5"
        />
      )}

      {status === 'failed' ? (
        <div role="alert" className="flex flex-col items-center gap-3 p-6 text-center">
          <ImageOff aria-hidden="true" className="size-10 text-coral" />
          <p className="font-bold text-foam">The puzzle picture could not be loaded.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setStatus('loading')
              setAttempt((n) => n + 1)
            }}
          >
            <RotateCw aria-hidden="true" className="size-4" />
            Reload picture
          </button>
        </div>
      ) : (
        <img
          key={attempt}
          src={image}
          alt={label}
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('failed')}
          className={`max-h-[26rem] w-full rounded-2xl object-contain transition-opacity duration-200 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  )
}
