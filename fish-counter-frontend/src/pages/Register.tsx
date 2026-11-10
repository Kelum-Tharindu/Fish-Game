import { zodResolver } from '@hookform/resolvers/zod'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate } from 'react-router'
import { z } from 'zod'
import { googleSignInMessage } from '../api/authMessages'
import { toApiError } from '../api/axios'
import GoogleSignInButton from '../components/GoogleSignInButton'
import AuthLayout from '../components/AuthLayout'
import LoadingSpinner from '../components/LoadingSpinner'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/AuthContext'

const utf8Bytes = (value: string) => new TextEncoder().encode(value).length

// Mirrors the backend's validation (RegisterRequest) so players get instant feedback.
// The server remains the authority and re-validates everything.
const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(1, 'Choose a username.')
      .max(50, 'Usernames have at most 50 characters.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .refine((value) => utf8Bytes(value) <= 72, 'That password is too long (72 bytes at most).'),
    confirmPassword: z.string().min(1, 'Type the password again.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match.',
  })

type RegisterValues = z.infer<typeof registerSchema>

export default function Register() {
  const { user, register: registerAccount, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { username: '', password: '', confirmPassword: '' },
  })

  if (user) return <Navigate to="/dashboard" replace />

  async function onSubmit({ username, password }: RegisterValues) {
    setFormError(null)
    try {
      // confirmPassword is a UI-only field and is deliberately not sent.
      await registerAccount({ username, password })
      // Registration does not log the player in: continue to the login page.
      navigate('/login', { replace: true, state: { registered: true, username } })
    } catch (error) {
      const failure = toApiError(error)
      if (failure.status === 409) {
        setError('username', { message: 'That username is already taken. Please choose another.' })
      } else {
        setFormError(failure.message)
      }
    }
  }

  // Google needs no separate sign-up: the first sign-in creates the account.
  async function onGoogleCredential(credential: string) {
    setFormError(null)
    try {
      await loginWithGoogle(credential)
    } catch (error) {
      setFormError(googleSignInMessage(error))
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-4xl">Create your account</h1>
      <p className="mt-1 text-mist">Your progress and scores are saved to your account.</p>

      {formError && (
        <p role="alert" className="mt-4 rounded-2xl border border-coral/40 bg-coral/10 p-3 font-semibold text-coral">
          {formError}
        </p>
      )}

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-6 flex flex-col gap-5">
        <div>
          <label htmlFor="username" className="field-label">
            Username
          </label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={errors.username ? 'true' : 'false'}
            aria-describedby={errors.username ? 'username-error' : undefined}
            className="field-input"
            {...register('username')}
          />
          {errors.username && (
            <p id="username-error" role="alert" className="field-error">
              {errors.username.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={errors.password ? 'true' : 'false'}
            aria-describedby="password-hint password-error"
            {...register('password')}
          />
          <p id="password-hint" className="mt-1.5 text-sm text-mist">
            At least 8 characters.
          </p>
          {errors.password && (
            <p id="password-error" role="alert" className="field-error">
              {errors.password.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="field-label">
            Confirm password
          </label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            aria-describedby={errors.confirmPassword ? 'confirm-error' : undefined}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p id="confirm-error" role="alert" className="field-error">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-lg" disabled={isSubmitting}>
          {isSubmitting ? (
            <LoadingSpinner inline label="Creating account…" />
          ) : (
            <>
              <UserPlus aria-hidden="true" className="size-5" />
              Register
            </>
          )}
        </button>
      </form>

      <GoogleSignInButton text="signup_with" onCredential={onGoogleCredential} divider />

      <p className="mt-6 text-center text-mist">
        Already have an account?{' '}
        <Link to="/login" className="link">
          Log in
        </Link>
      </p>
    </AuthLayout>
  )
}
