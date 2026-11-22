import { beforeEach, describe, expect, it } from 'vitest'
import {
  GUEST_STORY_LIFETIME_DAYS,
  getGuestStories,
  getStorySaveKey,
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

describe('getGuestStories', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns an empty list when nothing is saved', () => {
    expect(getGuestStories()).toEqual([])
  })

  it('drops expired stories and their save keys, keeping fresh ones', () => {
    const fresh = story('fresh', 1)
    const expired = story('old', GUEST_STORY_LIFETIME_DAYS + 1)
    const expiredKey = getStorySaveKey(expired.storyId, expired.storyText)
    localStorage.setItem(
      'storyMixer:createdStories',
      JSON.stringify([fresh, expired]),
    )
    localStorage.setItem(expiredKey, 'true')

    expect(getGuestStories()).toEqual([fresh])
    expect(localStorage.getItem(expiredKey)).toBeNull()
    expect(
      JSON.parse(localStorage.getItem('storyMixer:createdStories')!),
    ).toEqual([fresh])
  })
})
