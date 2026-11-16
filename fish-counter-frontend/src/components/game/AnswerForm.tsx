import { zodResolver } from '@hookform/resolvers/zod'
import { Send } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import LoadingSpinner from '../shared/LoadingSpinner'

const answerSchema = z.object({
  answer: z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, 'Enter a whole number, for example 4.'),
})

type AnswerValues = z.infer<typeof answerSchema>

interface AnswerFormProps {

  onSubmit: (answer: number) => void

  disabled?: boolean

  submitting?: boolean
  submitLabel?: string
}

export default function AnswerForm({
  onSubmit,
  disabled = false,
  submitting = false,
  submitLabel = 'Submit answer',
}: AnswerFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AnswerValues>({
    resolver: zodResolver(answerSchema),
    defaultValues: { answer: '' },
  })

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => onSubmit(Number(values.answer)))}
      className="mx-auto flex w-full max-w-md flex-col gap-3"
    >
      <div>
        <label htmlFor="answer" className="field-label">
          Your answer
        </label>
        <input
          id="answer"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          autoFocus
          disabled={disabled}
          aria-invalid={errors.answer ? 'true' : 'false'}
          aria-describedby={errors.answer ? 'answer-error' : undefined}
          className="field-input min-h-16 text-center font-display text-4xl font-bold tabular-nums"
          {...register('answer')}
        />
        {errors.answer && (
          <p id="answer-error" role="alert" className="field-error">
            {errors.answer.message}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn-primary btn-lg" disabled={disabled}>
        {submitting ? (
          <LoadingSpinner inline label="Checking…" />
        ) : (
          <>
            <Send aria-hidden="true" className="size-5" />
            {submitLabel}
          </>
        )}
      </button>
    </form>
  )
}
