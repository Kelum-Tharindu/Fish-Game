import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AnswerForm from './game/AnswerForm'
import ConfirmDialog from './shared/ConfirmDialog'
import ErrorNotice from './shared/ErrorNotice'
import FishPuzzle from './game/FishPuzzle'
import LivesDisplay from './game/LivesDisplay'
import LoadingSpinner from './shared/LoadingSpinner'

describe('LivesDisplay', () => {
  it('describes the lives the server reported', () => {
    render(<LivesDisplay remaining={2} lost={1} />)
    expect(screen.getByRole('img', { name: '2 lives remaining' })).toBeInTheDocument()
  })

  it('uses the singular for one life and flags none left', () => {
    const { rerender } = render(<LivesDisplay remaining={1} lost={0} />)
    expect(screen.getByRole('img', { name: '1 life remaining' })).toBeInTheDocument()

    rerender(<LivesDisplay remaining={0} lost={1} />)
    expect(screen.getByRole('img', { name: '0 lives remaining' })).toBeInTheDocument()
    expect(screen.getByText('No lives left')).toBeInTheDocument()
  })

  it('collapses to a count when there are many lives', () => {
    render(<LivesDisplay remaining={9} lost={4} />)
    expect(screen.getByText('× 9')).toBeInTheDocument()
  })
})

describe('FishPuzzle', () => {
  it('renders the question and the picture, with a loading state until it loads', () => {
    render(<FishPuzzle image="https://example.test/fish.png" question="How many fish are there?" />)

    expect(screen.getByText('How many fish are there?')).toBeInTheDocument()
    const image = screen.getByRole('img', { name: /puzzle picture/i })
    expect(image).toHaveAttribute('src', 'https://example.test/fish.png')
    expect(screen.getByRole('status', { name: /loading puzzle picture/i })).toBeInTheDocument()

    fireEvent.load(image)
    expect(screen.queryByRole('status', { name: /loading puzzle picture/i })).not.toBeInTheDocument()
  })

  it('supports data: URIs', () => {
    const dataUri = 'data:image/png;base64,iVBORw0KGgo='
    render(<FishPuzzle image={dataUri} question="Solve it" />)
    expect(screen.getByRole('img', { name: /puzzle picture/i })).toHaveAttribute('src', dataUri)
  })

  it('shows an error with a reload action when the picture fails to load', async () => {
    const user = userEvent.setup()
    render(<FishPuzzle image="https://example.test/broken.png" question="How many?" />)

    fireEvent.error(screen.getByRole('img', { name: /puzzle picture/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be loaded/i)

    await user.click(screen.getByRole('button', { name: /reload picture/i }))
    expect(screen.getByRole('img', { name: /puzzle picture/i })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('AnswerForm', () => {
  it('submits the numeric answer with the keyboard (type, Enter)', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<AnswerForm onSubmit={onSubmit} />)

    await user.type(screen.getByLabelText('Your answer'), '12{Enter}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(12)
  })

  it('uses the numeric keypad on mobile and focuses the field on mount', () => {
    render(<AnswerForm onSubmit={vi.fn()} />)
    const input = screen.getByLabelText('Your answer')
    expect(input).toHaveAttribute('inputmode', 'numeric')
    expect(input).toHaveFocus()
  })

  it.each(['', 'abc', '1.5', '-3', '12a'])('rejects %j without calling onSubmit', async (value) => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<AnswerForm onSubmit={onSubmit} />)

    if (value) await user.type(screen.getByLabelText('Your answer'), value)
    await user.click(screen.getByRole('button', { name: /submit answer/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/whole number/i)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('is fully disabled while a request is pending', () => {
    render(<AnswerForm onSubmit={vi.fn()} disabled submitting />)
    expect(screen.getByLabelText('Your answer')).toBeDisabled()
    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByRole('button')).toHaveTextContent(/checking/i)
  })
})

describe('ConfirmDialog', () => {
  const baseProps = {
    open: true,
    title: 'Abandon this game?',
    description: 'You will lose progress.',
    confirmLabel: 'Abandon',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  }

  it('renders nothing while closed', () => {
    render(<ConfirmDialog {...baseProps} open={false} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is an accessible modal that focuses the safe (cancel) button first', () => {
    render(<ConfirmDialog {...baseProps} cancelLabel="Keep playing" />)
    const dialog = screen.getByRole('dialog', { name: 'Abandon this game?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('You will lose progress.')
    expect(screen.getByRole('button', { name: 'Keep playing' })).toHaveFocus()
  })

  it('cancels with Escape and confirms with the confirm button', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<ConfirmDialog {...baseProps} onCancel={onCancel} onConfirm={onConfirm} />)

    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Abandon' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('traps Tab focus inside the dialog', async () => {
    const user = userEvent.setup()
    render(<ConfirmDialog {...baseProps} cancelLabel="Cancel" />)
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    const confirm = screen.getByRole('button', { name: 'Abandon' })

    expect(cancel).toHaveFocus()
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()                                              
    expect(cancel).toHaveFocus()
  })

  it('locks every action while busy and shows request errors', () => {
    render(<ConfirmDialog {...baseProps} busy error="Could not abandon" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not abandon')
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })
})

describe('ErrorNotice and LoadingSpinner', () => {
  it('announces errors and offers a retry only when provided', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const { rerender } = render(<ErrorNotice message="Cannot reach the server." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()

    rerender(<ErrorNotice message="Cannot reach the server." onRetry={onRetry} />)
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('exposes the loading label to assistive technology', () => {
    render(<LoadingSpinner label="Loading your progress…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your progress…')
  })
})
