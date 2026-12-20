import { beforeEach, describe, expect, it } from 'vitest'
import {
  GUEST_STORY_LIFETIME_DAYS,
  claimGuestStory,
  getStoredStories,
  getStorySaveKey,
  pruneExpiredGuestStories,
} from '@/lib/guestStories'
import type { SavedStory } from '@/types/story'

const DAY_MS = 24 * 60 * 60 * 1000

const story = (id: string, ageDays: number): SavedStory => ({
  id,
  storyId: `story-${id}`,
  title: `Story ${id}`,
  storyText: `Text ${id}`,
  formValues: {},
  createdAt: Date.now() - ageDays * DAY_MS,
})

const STORIES_KEY = 'storyMixer:createdStories'

describe('guest stories', () => {
  const fresh = story('fresh', 1)
  const expired = story('old', GUEST_STORY_LIFETIME_DAYS + 1)
  const expiredKey = getStorySaveKey(expired.storyId, expired.storyText)

  beforeEach(() => {
    localStorage.clear()
  })

  it('returns an empty list when nothing is saved', () => {
    expect(getStoredStories()).toEqual([])
  })

  it('reading keeps expired stories in storage', () => {
    localStorage.setItem(STORIES_KEY, JSON.stringify([fresh, expired]))
    localStorage.setItem(expiredKey, 'true')

    expect(getStoredStories()).toEqual([fresh, expired])
    expect(localStorage.getItem(expiredKey)).toBe('true')
  })

  it('pruning keeps old stories saved while signed in', () => {
    const owned = {
      ...story('owned', GUEST_STORY_LIFETIME_DAYS + 1),
      ownerId: 'user-1',
    }
    localStorage.setItem(STORIES_KEY, JSON.stringify([owned, expired]))

    pruneExpiredGuestStories()

    expect(getStoredStories()).toEqual([owned])
  })

  it('claiming gives a matching guest story an owner so it no longer expires', () => {
    localStorage.setItem(STORIES_KEY, JSON.stringify([expired]))

    claimGuestStory(expired.storyId, expired.storyText, 'user-1')
    pruneExpiredGuestStories()

    expect(getStoredStories()).toEqual([{ ...expired, ownerId: 'user-1' }])
  })

  it('claiming leaves stories owned by someone else alone', () => {
    const owned = { ...expired, ownerId: 'user-2' }
    localStorage.setItem(STORIES_KEY, JSON.stringify([owned]))

    claimGuestStory(owned.storyId, owned.storyText, 'user-1')

    expect(getStoredStories()).toEqual([owned])
  })

  it('pruning drops expired stories and their save keys, keeping fresh ones', () => {
    localStorage.setItem(STORIES_KEY, JSON.stringify([fresh, expired]))
    localStorage.setItem(expiredKey, 'true')

    pruneExpiredGuestStories()

    expect(getStoredStories()).toEqual([fresh])
    expect(localStorage.getItem(expiredKey)).toBeNull()
  })
})
