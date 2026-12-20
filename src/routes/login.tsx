import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { LoginForm } from '@/components/LoginForm'
import type { LoginFormValues, LoginMode } from '@/types/auth'
import { getAuthErrorMessage, login, signup } from '@/lib/auth'
import { parseRedirect } from '@/lib/redirect'

export const Route = createFileRoute('/login')({
  validateSearch: (search): { mode: LoginMode; redirect?: string } => ({
    mode: z.enum(['login', 'signup']).catch('login').parse(search.mode),
    redirect: parseRedirect(search.redirect),
  }),
  component: LoginComponent,
})

function LoginComponent() {
  const { mode, redirect } = Route.useSearch()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  const handleModeChange = (nextMode: LoginMode) => {
    setError(null)
    navigate({
      to: '/login',
      search: { mode: nextMode, redirect },
      replace: true,
    })
  }

  const handleSubmit = async (values: LoginFormValues) => {
    setError(null)
    setIsLoading(true)
    try {
      if (mode === 'signup') {
        await signup(values.name.trim(), values.email, values.password)
      } else {
        await login(values.email, values.password)
      }
      if (isMounted.current) {
        navigate({ href: redirect ?? '/' })
      }
    } catch (submitError) {
      setError(getAuthErrorMessage(submitError, mode))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="pt-6">
      <LoginForm
        mode={mode}
        onModeChange={handleModeChange}
        onSubmit={(values) => void handleSubmit(values)}
        onContinueAsGuest={() => navigate({ href: redirect ?? '/' })}
        error={error}
        isLoading={isLoading}
      />
    </div>
  )
}
