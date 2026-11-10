import type { ReactNode } from 'react'

interface SceneBannerProps {
  /** Wide scene picture with a dark, empty area on the left for text. */
  image: string
  children: ReactNode
  className?: string
}

/**
 * A page header drawn over a scene picture. The picture is decorative
 * (empty alt) and a left-to-right shade keeps the text readable on any size.
 */
export default function SceneBanner({ image, children, className = '' }: SceneBannerProps) {
  return (
    <section
      className={`relative isolate overflow-hidden rounded-3xl border border-white/10 bg-abyss shadow-soft ${className}`}
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 -z-10 size-full object-cover object-right"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-abyss/95 via-abyss/60 to-abyss/0 sm:via-abyss/40"
      />
      <div className="px-6 py-8 sm:px-10 sm:py-12">{children}</div>
    </section>
  )
}
