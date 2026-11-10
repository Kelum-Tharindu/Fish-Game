import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Info, LogIn } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, type Location } from 'react-router'
import { z } from 'zod'
import { googleSignInMessage } from '../api/authMessages'
import { toApiError } from '../api/axios'
import GoogleSignInButton from '../components/GoogleSignInButton'
import AuthLayout from '../components/AuthLayout'
import LoadingSpinner from '../components/LoadingSpinner'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/AuthContext'

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username.').max(50, 'Usernames have at most 50 characters.'),
  password: z.string().min(1, 'Enter your password.'),
})

type LoginValues = z.infer<typeof loginSchema>

interface LoginLocationState {
  /** Where the player was heading before being sent to the login page. */
  from?: Pick<Location, 'pathname'> & Partial<Location>
  registered?: boolean
  username?: string
}

export default function Login() {
  const { user, login, loginWithGoogle, notice } = useAuth()
  const location = useLocation()
  const state = (location.state ?? {}) as LoginLocationState
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: state.username ?? '', password: '' },
  })

  // Signed-in players (including right after a successful login) move on.
  if (user) {
    const target = state.from ? `${state.from.pathname}${state.from.search ?? ''}` : '/dashboard'
    return <Navigate to={target} replace />
  }

  async function onSubmit(values: LoginValues) {
    setFormError(null)
    try {
      await login(values)
    } catch (error) {
      const failure = toApiError(error)
      setFormError(
        failure.status === 401
          ? 'Incorrect username or password.'
          : failure.status === 403
            ? 'The security check failed. Please reload the page and try again.'
            : failure.message,
      )
    }
  }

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
      <h1 className="text-4xl">Welcome back</h1>
      <p className="mt-1 text-mist">Log in to continue your dive.</p>

      {state.registered && (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-2xl bg-turquoise/10 p-3 font-semibold text-turquoise">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          Account created. You can log in now.
        </p>
      )}
      {(notice || (state.from && !state.registered)) && (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-2xl bg-gold/10 p-3 font-semibold text-gold">
          <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          {notice ?? 'Please log in to continue. Your game progress is saved on the server.'}
        </p>
      )}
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
            <p id="username-error" className="field-error">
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
            autoComplete="current-password"
            aria-invalid={errors.password ? 'true' : 'false'}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          {errors.password && (
            <p id="password-error" className="field-error">
              {errors.password.message}
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-lg" disabled={isSubmitting}>
          {isSubmitting ? (
            <LoadingSpinner inline label="Logging in…" />
          ) : (
            <>
              <LogIn aria-hidden="true" className="size-5" />
              Log in
            </>
          )}
        </button>
      </form>

      <GoogleSignInButton text="signin_with" onCredential={onGoogleCredential} divider />

      <p className="mt-6 text-center text-mist">
        New to Fish Counter?{' '}
        <Link to="/register" className="link">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
