import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import {
  getAuthErrorMessage,
  getAuthState,
  getInitials,
  login,
  logout,
  restoreSession,
  signup,
} from '@/lib/auth'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const ADA = {
  id: 'f2c3a1e0-0000-0000-0000-000000000001',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00Z',
}

const fetchMock = vi.fn<typeof fetch>()
const calledPaths = () =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)

describe('auth store', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(async () => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await logout()
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('starts loading so the guest banner does not flash', () => {
    expect(getAuthState().status).toBe('loading')
  })

  it('login stores the user from /users/me', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 't', expiresAt: '' }))
      .mockResolvedValueOnce(json(200, ADA))

    await login(ADA.email, 'correct-horse-battery')

    expect(getAuthState()).toEqual({
      status: 'signedIn',
      user: { id: ADA.id, name: ADA.name, email: ADA.email },
    })
    expect(calledPaths()).toEqual(['/auth/login', '/users/me'])
  })

  it('login failure throws and leaves the user signed out', async () => {
    fetchMock.mockResolvedValueOnce(json(401))

    await expect(login(ADA.email, 'wrong')).rejects.toBeInstanceOf(ApiError)
    expect(getAuthState().user).toBeNull()
  })

  it('signup creates the account then logs in', async () => {
    fetchMock
      .mockResolvedValueOnce(json(201, ADA))
      .mockResolvedValueOnce(json(200, { accessToken: 't', expiresAt: '' }))
      .mockResolvedValueOnce(json(200, ADA))

    await signup(ADA.name, ADA.email, 'correct-horse-battery')

    expect(getAuthState().status).toBe('signedIn')
    expect(calledPaths()).toEqual(['/users', '/auth/login', '/users/me'])
  })

  it('restoreSession signs in when the refresh cookie is valid', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 't', expiresAt: '' }))
      .mockResolvedValueOnce(json(200, ADA))

    await restoreSession()

    expect(getAuthState().status).toBe('signedIn')
  })

  it('restoreSession falls back to guest without a valid cookie', async () => {
    fetchMock.mockResolvedValueOnce(json(401))

    await restoreSession()

    expect(getAuthState()).toEqual({ status: 'guest', user: null })
  })

  it('logout becomes guest even if the request fails', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 't', expiresAt: '' }))
      .mockResolvedValueOnce(json(200, ADA))
    await login(ADA.email, 'correct-horse-battery')
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await logout()

    expect(getAuthState()).toEqual({ status: 'guest', user: null })
  })
})

describe('getAuthErrorMessage', () => {
  it.each([
    [401, 'login', 'Email or password is incorrect.'],
    [
      409,
      'signup',
      'An account with this email already exists. Try logging in.',
    ],
    [400, 'signup', 'Check your details and try again.'],
    [500, 'login', 'Something went wrong. Please try again.'],
  ] as const)('maps %i (%s)', (status, mode, message) => {
    expect(getAuthErrorMessage(new ApiError(status), mode)).toBe(message)
  })

  it('uses a generic message for network errors', () => {
    expect(getAuthErrorMessage(new TypeError('Failed to fetch'), 'login')).toBe(
      'Something went wrong. Please try again.',
    )
  })
})

describe('getInitials', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['  sam  ', 'S'],
    ['Mary Ann Evans', 'ME'],
    ['', ''],
  ])('%s -> %s', (name, initials) => {
    expect(getInitials(name)).toBe(initials)
  })
})
