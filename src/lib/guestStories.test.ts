import { beforeEach, describe, expect, it } from 'vitest'
import {
  GUEST_STORY_LIFETIME_DAYS,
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

  it('pruning drops expired stories and their save keys, keeping fresh ones', () => {
    localStorage.setItem(STORIES_KEY, JSON.stringify([fresh, expired]))
    localStorage.setItem(expiredKey, 'true')

    pruneExpiredGuestStories()

    expect(getStoredStories()).toEqual([fresh])
    expect(localStorage.getItem(expiredKey)).toBeNull()
  })
})
