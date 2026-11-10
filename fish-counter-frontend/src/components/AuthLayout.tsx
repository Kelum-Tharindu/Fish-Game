import type { ReactNode } from 'react'

/**
 * Frame for the login and register forms: a picture panel on wide screens,
 * the form alone on phones.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="page flex justify-center">
      <div className="card card-glow grid w-full max-w-4xl overflow-hidden !p-0 md:grid-cols-[0.9fr_1fr]">
        <div aria-hidden="true" className="relative hidden min-h-[34rem] md:block">
          <img
            src="/images/auth-side.jpg"
            alt=""
            decoding="async"
            className="absolute inset-0 size-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-abyss/90 via-abyss/10 to-transparent" />
          <div className="absolute inset-x-8 bottom-8">
            <p className="font-display text-3xl font-semibold">
              Count fast.
              <br />
              <span className="text-gold">Dive deep.</span>
            </p>
            <p className="mt-2 text-mist">Every level you clear is saved to your account.</p>
          </div>
        </div>
        <div className="p-6 sm:p-10">{children}</div>
      </div>
    </div>
  )
}
