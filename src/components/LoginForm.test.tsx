import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LoginForm } from '@/components/LoginForm'
import type { LoginFormProps } from '@/types/auth'

const renderForm = (props: Partial<LoginFormProps> = {}) => {
  const handlers = {
    onModeChange: vi.fn(),
    onSubmit: vi.fn(),
    onContinueAsGuest: vi.fn(),
  }
  render(<LoginForm mode="login" {...handlers} {...props} />)
  return handlers
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

const submitForm = () =>
  fireEvent.click(document.querySelector('form button[type="submit"]')!)

describe('LoginForm', () => {
  it('shows field errors and does not submit when empty', () => {
    const { onSubmit } = renderForm()

    submitForm()

    expect(screen.getByText('Enter a valid email')).toBeTruthy()
    expect(screen.getByText('Enter your password')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits valid login values', () => {
    const { onSubmit } = renderForm()

    type('Email', 'ada@example.com')
    type('Password', 'secret')
    submitForm()

    expect(onSubmit).toHaveBeenCalledWith({
      name: '',
      email: 'ada@example.com',
      password: 'secret',
    })
  })

  it('requires a name and 8+ character password on signup', () => {
    const { onSubmit } = renderForm({ mode: 'signup' })

    type('Email', 'ada@example.com')
    type('Password', 'short')
    submitForm()

    expect(screen.getByText('Enter your name')).toBeTruthy()
    expect(
      screen.getByText('Password must be at least 8 characters'),
    ).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows the server error as an alert', () => {
    renderForm({ error: 'Email or password is incorrect.' })

    expect(screen.getByRole('alert').textContent).toContain(
      'Email or password is incorrect.',
    )
  })

  it('disables submit while loading', () => {
    renderForm({ isLoading: true })

    const button = screen.getByRole('button', { name: /logging in/i })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it('switches mode from the tabs', () => {
    const { onModeChange } = renderForm()

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(onModeChange).toHaveBeenCalledWith('signup')
  })
})
