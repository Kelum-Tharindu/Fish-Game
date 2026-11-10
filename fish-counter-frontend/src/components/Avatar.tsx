import { useState } from 'react'

interface AvatarProps {
  /** data: URL of an uploaded photo, https URL of a Google picture, or null. */
  src: string | null
  /** Used for the initial letter when there is no (working) picture. */
  name: string
  /** Tailwind size classes, e.g. "size-10". */
  className?: string
  /** Accessible description; leave empty when the name is shown next to it. */
  alt?: string
}

/** Round profile picture with a coloured initial as the fallback. */
export default function Avatar({ src, name, className = 'size-10', alt = '' }: AvatarProps) {
  // Remember which source failed, so a new picture is tried again automatically.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = src !== null && src !== failedSrc

  if (showImage) {
    return (
      <img
        src={src}
        alt={alt}
        // Google's picture host rejects some referrers; nothing is leaked this way either.
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailedSrc(src)}
        className={`${className} shrink-0 rounded-full border-2 border-white/20 bg-deep object-cover`}
      />
    )
  }
  return (
    <span
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`${className} grid shrink-0 place-items-center rounded-full border-2 border-white/20 bg-linear-to-b from-[#ffd866] to-[#f2a541] font-display font-bold text-abyss`}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
