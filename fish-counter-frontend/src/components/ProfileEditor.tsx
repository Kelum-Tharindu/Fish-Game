import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Check, Mail, ShieldCheck, Trash2 } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError, toApiError } from '../api/axios'
import { removeAvatar, updateProfile, uploadAvatar } from '../api/playerApi'
import type { User } from '../types'
import { ACCEPTED_PHOTO_TYPES, resizeToSquareJpeg, validatePhoto } from '../utils/imageResize'
import Avatar from './Avatar'
import LoadingSpinner from './LoadingSpinner'

const isAxiosFailure = (error: Error) => 'isAxiosError' in error

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a display name.')
    .max(50, 'Display names have at most 50 characters.'),
})

type ProfileValues = z.infer<typeof profileSchema>

interface ProfileEditorProps {
  user: User
  /** Receives the updated user after every successful save (name or photo). */
  onUserChange: (user: User) => void
}

/**
 * Edit the player's own profile: photo and display name. The login username is
 * shown but fixed - it identifies the account and its tokens.
 */
export default function ProfileEditor({ user, onUserChange }: ProfileEditorProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoNotice, setPhotoNotice] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: user.displayName },
  })

  // Only an uploaded photo (a data: URL) can be removed; a Google picture is not ours to delete.
  const hasUploadedPhoto = user.avatar?.startsWith('data:') ?? false

  async function onPhotoChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // lets the same file be picked again later
    if (!file) return
    setPhotoError(null)
    setPhotoNotice(null)
    const problem = validatePhoto(file)
    if (problem) {
      setPhotoError(problem)
      return
    }
    setPhotoBusy(true)
    try {
      const prepared = await resizeToSquareJpeg(file)
      onUserChange(await uploadAvatar(prepared, prepared.name))
      setPhotoNotice('Photo updated.')
    } catch (error) {
      // Local problems (e.g. an undecodable image) carry their own wording; HTTP ones are normalised.
      setPhotoError(
        error instanceof Error && !(error instanceof ApiError) && !isAxiosFailure(error)
          ? error.message
          : toApiError(error).message,
      )
    } finally {
      setPhotoBusy(false)
    }
  }

  async function onRemovePhoto() {
    setPhotoError(null)
    setPhotoNotice(null)
    setPhotoBusy(true)
    try {
      onUserChange(await removeAvatar())
      setPhotoNotice('Photo removed.')
    } catch (error) {
      setPhotoError(toApiError(error).message)
    } finally {
      setPhotoBusy(false)
    }
  }

  async function onSubmit(values: ProfileValues) {
    setNameError(null)
    setSaved(false)
    try {
      const updated = await updateProfile(values.displayName)
      onUserChange(updated)
      reset({ displayName: updated.displayName })
      setSaved(true)
    } catch (error) {
      setNameError(toApiError(error).message)
    }
  }

  return (
    <section aria-labelledby="edit-profile-heading" className="card mt-8">
      <h2 id="edit-profile-heading" className="text-2xl">
        Edit profile
      </h2>

      <div className="mt-6 grid gap-8 md:grid-cols-[auto_1fr]">
        {/* Photo */}
        <div className="flex flex-col items-center gap-3 md:w-48">
          <Avatar
            src={user.avatar}
            name={user.displayName}
            alt="Your profile photo"
            className="size-32 text-5xl"
          />
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_PHOTO_TYPES.join(',')}
            aria-label="Choose a profile photo"
            className="sr-only"
            tabIndex={-1}
            onChange={onPhotoChosen}
          />
          <button
            type="button"
            className="btn btn-primary w-full"
            disabled={photoBusy}
            onClick={() => fileInput.current?.click()}
          >
            {photoBusy ? <LoadingSpinner inline label="Saving…" /> : (
              <>
                <Camera aria-hidden="true" className="size-5" />
                Change photo
              </>
            )}
          </button>
          {hasUploadedPhoto && (
            <button type="button" className="btn btn-secondary w-full" disabled={photoBusy} onClick={onRemovePhoto}>
              <Trash2 aria-hidden="true" className="size-4" />
              Remove photo
            </button>
          )}
          <p className="text-center text-xs text-mist">PNG, JPEG or WebP. It is cropped to a square.</p>
          {photoError && (
            <p role="alert" className="field-error text-center">
              {photoError}
            </p>
          )}
          {photoNotice && (
            <p role="status" className="text-center text-sm font-bold text-turquoise">
              {photoNotice}
            </p>
          )}
        </div>

        {/* Details */}
        <div>
          <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div>
              <label htmlFor="displayName" className="field-label">
                Display name
              </label>
              <input
                id="displayName"
                type="text"
                autoComplete="nickname"
                maxLength={60}
                aria-invalid={errors.displayName ? 'true' : 'false'}
                aria-describedby={errors.displayName ? 'displayName-error' : undefined}
                className="field-input"
                {...register('displayName', { onChange: () => setSaved(false) })}
              />
              {errors.displayName && (
                <p id="displayName-error" role="alert" className="field-error">
                  {errors.displayName.message}
                </p>
              )}
            </div>

            {nameError && (
              <p role="alert" className="rounded-2xl border border-coral/40 bg-coral/10 p-3 font-semibold text-coral">
                {nameError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-gold" disabled={isSubmitting || !isDirty}>
                {isSubmitting ? <LoadingSpinner inline label="Saving…" /> : 'Save changes'}
              </button>
              {saved && (
                <p role="status" className="flex items-center gap-1.5 font-bold text-turquoise">
                  <Check aria-hidden="true" className="size-5" />
                  Profile saved.
                </p>
              )}
            </div>
          </form>

          <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
            <div className="stat-tile">
              <dt className="font-bold text-mist">Username</dt>
              <dd className="mt-1 text-lg font-extrabold break-all">{user.username}</dd>
              <dd className="mt-1 text-xs text-mist">Your login name - it cannot be changed.</dd>
            </div>
            <div className="stat-tile">
              <dt className="font-bold text-mist">Sign-in method</dt>
              <dd className="mt-1 flex items-center gap-2 text-lg font-extrabold">
                <ShieldCheck aria-hidden="true" className="size-5 text-turquoise" />
                {user.googleAccount ? 'Google' : 'Username & password'}
              </dd>
              {user.email && (
                <dd className="mt-1 flex items-center gap-1.5 text-xs text-mist break-all">
                  <Mail aria-hidden="true" className="size-3.5 shrink-0" />
                  {user.email}
                </dd>
              )}
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
