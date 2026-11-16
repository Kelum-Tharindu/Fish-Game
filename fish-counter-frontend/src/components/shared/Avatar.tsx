import { useState } from 'react'

interface AvatarProps {

  src: string | null

  name: string

  className?: string

  alt?: string
}

export default function Avatar({ src, name, className = 'size-10', alt = '' }: AvatarProps) {

  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = src !== null && src !== failedSrc

  if (showImage) {
    return (
      <img
        src={src}
        alt={alt}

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
