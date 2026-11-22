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

interface ApiFetchOptions {
  method?: string
  body?: unknown
  auth?: boolean
}

let accessToken: string | null = null
let pendingRefresh: Promise<boolean> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

// Tokens rotate on use, so concurrent callers share one refresh.
export function refreshAccessToken(): Promise<boolean> {
  pendingRefresh ??= (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!response.ok) {
        accessToken = null
        return false
      }
      const token = (await response.json()) as AccessTokenResponse
      accessToken = token.accessToken
      return true
    } catch {
      accessToken = null
      return false
    } finally {
      pendingRefresh = null
    }
  })()
  return pendingRefresh
}

export async function apiFetch<T>(
  path: string,
  { method = 'GET', body, auth = false }: ApiFetchOptions = {},
): Promise<T> {
  const send = () => {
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
