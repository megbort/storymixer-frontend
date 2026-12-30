import { beforeEach, describe, expect, it } from 'vitest'
import {
  GUEST_STORY_LIFETIME_DAYS,
  addNewStory,
  getGuestStories,
  getStoredStories,
  getStorySaveKey,
  pruneExpiredGuestStories,
  removeGuestStories,
  removeStoredStory,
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

  it('adding a new story stores it with its save key', () => {
    const added = addNewStory({
      storyId: '0005',
      title: 'A Moment',
      storyText: 'The dog jumped.',
      formValues: { noun1: 'dog' },
      ownerId: 'user-1',
    })

    expect(added).not.toBeNull()
    expect(getStoredStories()).toEqual([added])
    expect(
      localStorage.getItem(getStorySaveKey('0005', 'The dog jumped.')),
    ).toBe(added!.id)
  })

  it('adding the same story again is ignored, even after it left storage', () => {
    const newStory = {
      storyId: '0005',
      title: 'A Moment',
      storyText: 'The dog jumped.',
      formValues: {},
    }
    const first = addNewStory(newStory)
    removeStoredStory(first!.id)

    expect(addNewStory(newStory)).toBeNull()
    expect(getStoredStories()).toEqual([])
  })

  it('guest stories leave out stories owned by an account', () => {
    const owned = { ...story('owned', 1), ownerId: 'user-1' }
    localStorage.setItem(STORIES_KEY, JSON.stringify([fresh, owned]))

    expect(getGuestStories()).toEqual([fresh])
  })

  it('removing guest stories keeps stories owned by an account', () => {
    const owned = { ...story('owned', 1), ownerId: 'user-1' }
    localStorage.setItem(STORIES_KEY, JSON.stringify([fresh, owned]))

    removeGuestStories()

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
