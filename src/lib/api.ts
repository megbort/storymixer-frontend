import type { AccessTokenResponse } from '@/types/auth'

export const API_URL = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:5263'
).replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

export class SessionChangedError extends Error {
  constructor() {
    super('The signed-in account changed')
    this.name = 'SessionChangedError'
  }
}

interface ApiFetchOptions {
  method?: string
  body?: unknown
  auth?: boolean
  asUser?: string
}

let accessToken: string | null = null
let tokenVersion = 0
let pendingRefresh: Promise<boolean> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
  tokenVersion++
}

export const REFRESH_LOCK_NAME = 'storymixer:refresh'

function withCrossTabLock<T>(task: () => Promise<T>): Promise<T> {
  return 'locks' in navigator
    ? navigator.locks.request(REFRESH_LOCK_NAME, task)
    : task()
}

// Tokens rotate on use, so refreshes are shared in-tab and serialized across tabs.
export function refreshAccessToken(): Promise<boolean> {
  pendingRefresh ??= (async () => {
    const versionAtStart = tokenVersion
    // A login or logout that finished while refreshing owns the token now.
    const replaceToken = (token: string | null) => {
      if (tokenVersion === versionAtStart) {
        accessToken = token
      }
    }
    try {
      const response = await withCrossTabLock(() =>
        fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        }),
      )
      if (!response.ok) {
        replaceToken(null)
        return false
      }
      const token = (await response.json()) as AccessTokenResponse
      replaceToken(token.accessToken)
      return true
    } catch {
      replaceToken(null)
      return false
    } finally {
      pendingRefresh = null
    }
  })()
  return pendingRefresh
}

function tokenSubject(token: string): string | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(payload)) as { sub?: unknown }
    return typeof claims.sub === 'string' ? claims.sub : null
  } catch {
    return null
  }
}

export async function apiFetch<T>(
  path: string,
  { method = 'GET', body, auth = false, asUser }: ApiFetchOptions = {},
): Promise<T> {
  const send = () => {
    // The token is shared across logins and tabs, so check it still belongs to asUser.
    if (asUser && (!accessToken || tokenSubject(accessToken) !== asUser)) {
      throw new SessionChangedError()
    }
    const headers: Record<string, string> = {}
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    if (auth && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`
    }
    return fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }

  let response = await send()
  if (auth && response.status === 401 && (await refreshAccessToken())) {
    response = await send()
  }

  if (!response.ok) {
    throw new ApiError(response.status)
  }
  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}
