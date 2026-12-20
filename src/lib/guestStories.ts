import type { SavedStory } from '@/types/story'

export const GUEST_STORY_LIFETIME_DAYS = 5

const STORIES_KEY = 'storyMixer:createdStories'
const LIFETIME_MS = GUEST_STORY_LIFETIME_DAYS * 24 * 60 * 60 * 1000

export const getStorySaveKey = (storyId: string, storyText: string) =>
  `storyMixer:saved:${storyId}:${storyText}`

const isExpired = (story: SavedStory, now: number) =>
  story.ownerId === undefined &&
  typeof story.createdAt === 'number' &&
  now - story.createdAt > LIFETIME_MS

export function getStoredStories(): SavedStory[] {
  return JSON.parse(localStorage.getItem(STORIES_KEY) || '[]')
}

export function claimGuestStory(
  storyId: string,
  storyText: string,
  ownerId: string,
) {
  const stories = getStoredStories()
  const guestCopy = stories.find(
    (story) =>
      story.storyId === storyId &&
      story.storyText === storyText &&
      story.ownerId === undefined,
  )

  if (!guestCopy) {
    return
  }

  guestCopy.ownerId = ownerId
  localStorage.setItem(STORIES_KEY, JSON.stringify(stories))
}

export function pruneExpiredGuestStories() {
  const stories = getStoredStories()
  const now = Date.now()
  const expired = stories.filter((story) => isExpired(story, now))

  if (expired.length === 0) {
    return
  }

  expired.forEach((story) =>
    localStorage.removeItem(getStorySaveKey(story.storyId, story.storyText)),
  )
  const kept = stories.filter((story) => !isExpired(story, now))
  localStorage.setItem(STORIES_KEY, JSON.stringify(kept))
}
