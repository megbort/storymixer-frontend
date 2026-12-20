import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  API_URL,
  REFRESH_LOCK_NAME,
  ApiError,
  apiFetch,
  refreshAccessToken,
  setAccessToken,
} from '@/lib/api'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const fetchMock = vi.fn<typeof fetch>()

const authHeader = (call: number) =>
  (fetchMock.mock.calls[call][1]!.headers as Record<string, string>)
    .Authorization

describe('apiFetch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    setAccessToken(null)
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('sends JSON with credentials so the refresh cookie travels', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }))

    await apiFetch('/auth/login', { method: 'POST', body: { a: 1 } })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${API_URL}/auth/login`)
    expect(init?.credentials).toBe('include')
    expect(init?.body).toBe('{"a":1}')
  })

  it('attaches the bearer token only for auth requests', async () => {
    setAccessToken('token-1')
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {})))

    await apiFetch('/users/me', { auth: true })
    await apiFetch('/public')

    expect(authHeader(0)).toBe('Bearer token-1')
    expect(authHeader(1)).toBeUndefined()
  })

  it('refreshes once on 401 and retries with the new token', async () => {
    setAccessToken('expired')
    fetchMock
      .mockResolvedValueOnce(json(401))
      .mockResolvedValueOnce(json(200, { accessToken: 'fresh' }))
      .mockResolvedValueOnce(json(200, { name: 'Ada' }))

    const user = await apiFetch<{ name: string }>('/users/me', { auth: true })

    expect(user).toEqual({ name: 'Ada' })
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_URL}/auth/refresh`)
    expect(authHeader(2)).toBe('Bearer fresh')
  })

  it('throws ApiError with the status when refresh also fails', async () => {
    setAccessToken('expired')
    fetchMock.mockResolvedValueOnce(json(401)).mockResolvedValueOnce(json(401))

    await expect(apiFetch('/users/me', { auth: true })).rejects.toMatchObject({
      status: 401,
    } satisfies Partial<ApiError>)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('returns undefined for 204 responses', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(
      apiFetch('/auth/logout', { method: 'POST' }),
    ).resolves.toBeUndefined()
  })
})

describe('refreshAccessToken', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('shares one request between concurrent callers (tokens rotate)', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'fresh' }))

    const results = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
    ])

    expect(results).toEqual([true, true])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('serializes the refresh across tabs with a Web Lock', async () => {
    const lockNames: string[] = []
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (name: string, task: () => Promise<unknown>) => {
          lockNames.push(name)
          return task()
        },
      },
    })
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'fresh' }))

    try {
      await expect(refreshAccessToken()).resolves.toBe(true)
      expect(lockNames).toEqual([REFRESH_LOCK_NAME])
    } finally {
      Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it('returns false when the network fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(refreshAccessToken()).resolves.toBe(false)
  })
})
