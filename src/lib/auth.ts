import { useSyncExternalStore } from 'react'
import {
  ApiError,
  apiFetch,
  refreshAccessToken,
  setAccessToken,
} from '@/lib/api'
import type {
  AccessTokenResponse,
  AuthState,
  AuthUser,
  LoginMode,
} from '@/types/auth'

const LOADING: AuthState = { status: 'loading', user: null }
const GUEST: AuthState = { status: 'guest', user: null }

let state: AuthState = LOADING
const listeners = new Set<() => void>()

function setState(next: AuthState) {
  state = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function becomeGuest() {
  setAccessToken(null)
  setState(GUEST)
}

async function loadCurrentUser() {
  const user = await apiFetch<AuthUser>('/users/me', { auth: true })
  setState({
    status: 'signedIn',
    user: { id: user.id, name: user.name, email: user.email },
  })
}

export async function login(email: string, password: string) {
  const token = await apiFetch<AccessTokenResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  setAccessToken(token.accessToken)
  await loadCurrentUser()
}

export async function signup(name: string, email: string, password: string) {
  await apiFetch('/users', {
    method: 'POST',
    body: { name, email, password },
  })
  await login(email, password)
}

export async function logout() {
  await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined)
  becomeGuest()
}

export async function restoreSession() {
  if (await refreshAccessToken()) {
    const restored = await loadCurrentUser().then(
      () => true,
      () => false,
    )
    if (restored) {
      return
    }
  }
  becomeGuest()
}

export function useAuth() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  )
}

export function getAuthState() {
  return state
}

export function getAuthErrorMessage(error: unknown, mode: LoginMode) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Email or password is incorrect.'
    }
    if (error.status === 409) {
      return 'An account with this email already exists. Try logging in.'
    }
    if (error.status === 400) {
      return mode === 'signup'
        ? 'Check your details and try again.'
        : 'Enter a valid email and password.'
    }
  }
  return 'Something went wrong. Please try again.'
}

export function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}
