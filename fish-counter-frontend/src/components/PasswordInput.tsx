import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'

/**
 * Password field with a show/hide toggle. Spreads its props onto the <input>,
 * so it works directly with react-hook-form's `register(...)` (including `ref`).
 */
export default function PasswordInput({ className = '', ...inputProps }: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <input
        {...inputProps}
        type={visible ? 'text' : 'password'}
        className={`field-input pr-14 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-mist hover:text-foam"
      >
        {visible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
      </button>
    </div>
  )
}
