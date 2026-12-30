import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { API_URL, setAccessToken } from '@/lib/api'
import { getStoredStories } from '@/lib/guestStories'
import {
  deleteAllStories,
  deleteStory,
  getPendingUploads,
  listStories,
  uploadLocalStories,
} from '@/lib/savedStories'
import type { SavedStory, StoryResponse } from '@/types/story'

const STORIES_KEY = 'storyMixer:createdStories'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const fetchMock = vi.fn<typeof fetch>()

const localStory = (id: string, ownerId?: string): SavedStory => ({
  id,
  storyId: '0005',
  title: 'A Moment',
  storyText: `Text ${id}`,
  formValues: { noun1: 'dog' },
  createdAt: Date.UTC(2026, 11, 1),
  ownerId,
})

const tokenFor = (userId: string) =>
  `header.${btoa(JSON.stringify({ sub: userId }))}.signature`

const postedIds = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(init!.body as string).id)

describe('saved stories', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    setAccessToken(tokenFor('user-1'))
    localStorage.clear()
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('lists stories mapped to the shape the app uses', async () => {
    const response: StoryResponse = {
      id: 'story-1',
      templateId: '0005',
      title: 'A Moment',
      result: 'The dog jumped.',
      answers: { noun1: 'dog' },
      createdAt: '2026-12-01T00:00:00Z',
    }
    fetchMock.mockResolvedValueOnce(json(200, [response]))

    const stories = await listStories()

    expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/stories`)
    expect(stories).toEqual([
      {
        id: 'story-1',
        storyId: '0005',
        title: 'A Moment',
        storyText: 'The dog jumped.',
        formValues: { noun1: 'dog' },
        createdAt: Date.UTC(2026, 11, 1),
      },
    ])
  })

  it('deletes one story or all of them', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(204)))

    await deleteStory('story-1')
    await deleteAllStories()

    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method]),
    ).toEqual([
      [`${API_URL}/stories/story-1`, 'DELETE'],
      [`${API_URL}/stories`, 'DELETE'],
    ])
  })

  it('uploads guest and own stories in the API shape, then removes them locally', async () => {
    const guest = localStory('guest')
    const own = localStory('own', 'user-1')
    localStorage.setItem(STORIES_KEY, JSON.stringify([guest, own]))
    fetchMock.mockImplementation(() => Promise.resolve(json(201, {})))

    await uploadLocalStories('user-1')

    expect(postedIds()).toEqual(['guest', 'own'])
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toEqual({
      id: 'guest',
      templateId: '0005',
      title: 'A Moment',
      result: 'Text guest',
      answers: { noun1: 'dog' },
      createdAt: '2026-12-01T00:00:00.000Z',
    })
    expect(getStoredStories()).toEqual([])
  })

  it('leaves stories owned by another account alone', async () => {
    const other = localStory('other', 'user-2')
    localStorage.setItem(STORIES_KEY, JSON.stringify([other]))

    await uploadLocalStories('user-1')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(getStoredStories()).toEqual([other])
  })

  it('starts a fresh pass after one that had nothing to upload', async () => {
    await uploadLocalStories('user-1')
    localStorage.setItem(STORIES_KEY, JSON.stringify([localStory('later')]))
    fetchMock.mockResolvedValueOnce(json(201, {}))

    await uploadLocalStories('user-1')

    expect(postedIds()).toEqual(['later'])
  })

  it('keeps a story locally when its upload fails and carries on with the rest', async () => {
    const failing = localStory('failing')
    const working = localStory('working')
    localStorage.setItem(STORIES_KEY, JSON.stringify([failing, working]))
    fetchMock
      .mockResolvedValueOnce(json(500))
      .mockResolvedValueOnce(json(201, {}))

    await uploadLocalStories('user-1')

    expect(postedIds()).toEqual(['failing', 'working'])
    expect(getStoredStories()).toEqual([failing])
  })

  it('shares one upload pass between callers and includes stories added mid-pass', async () => {
    const first = localStory('first')
    const late = localStory('late')
    localStorage.setItem(STORIES_KEY, JSON.stringify([first]))
    fetchMock.mockImplementation(() => {
      if (!getStoredStories().some((story) => story.id === 'late')) {
        localStorage.setItem(
          STORIES_KEY,
          JSON.stringify([...getStoredStories(), late]),
        )
      }
      return Promise.resolve(json(201, {}))
    })

    const pass = uploadLocalStories('user-1')
    expect(uploadLocalStories('user-1')).toBe(pass)
    await pass

    expect(postedIds()).toEqual(['first', 'late'])
    expect(getStoredStories()).toEqual([])
  })

  it('stops the pass when another account signs in partway through', async () => {
    const first = localStory('first', 'user-1')
    const second = localStory('second', 'user-1')
    localStorage.setItem(STORIES_KEY, JSON.stringify([first, second]))
    fetchMock.mockImplementation(() => {
      setAccessToken(tokenFor('user-2'))
      return Promise.resolve(json(201, {}))
    })

    await uploadLocalStories('user-1')

    expect(postedIds()).toEqual(['first'])
    expect(getStoredStories()).toEqual([second])
  })

  it('sends nothing when the token belongs to another account', async () => {
    const own = localStory('own', 'user-1')
    localStorage.setItem(STORIES_KEY, JSON.stringify([own]))
    setAccessToken(tokenFor('user-2'))

    await uploadLocalStories('user-1')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(getStoredStories()).toEqual([own])
  })

  it('runs a separate pass for an account that signs in during another pass', async () => {
    localStorage.setItem(
      STORIES_KEY,
      JSON.stringify([
        localStory('one', 'user-1'),
        localStory('two', 'user-2'),
      ]),
    )
    let secondPass: Promise<void> | undefined
    fetchMock.mockImplementation(() => {
      if (!secondPass) {
        setAccessToken(tokenFor('user-2'))
        secondPass = uploadLocalStories('user-2')
      }
      return Promise.resolve(json(201, {}))
    })

    const firstPass = uploadLocalStories('user-1')
    await firstPass
    await secondPass

    expect(secondPass).not.toBe(firstPass)
    expect(postedIds()).toEqual(['one', 'two'])
    expect(getStoredStories()).toEqual([])
  })

  it('lists pending uploads for guest and own stories only', () => {
    const guest = localStory('guest')
    const own = localStory('own', 'user-1')
    const other = localStory('other', 'user-2')
    localStorage.setItem(STORIES_KEY, JSON.stringify([guest, own, other]))

    expect(getPendingUploads('user-1')).toEqual([guest, own])
  })
})
