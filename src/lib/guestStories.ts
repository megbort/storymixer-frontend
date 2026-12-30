import type { SavedStory } from '@/types/story'

export const GUEST_STORY_LIFETIME_DAYS = 5

const STORIES_KEY = 'storyMixer:createdStories'
const LIFETIME_MS = GUEST_STORY_LIFETIME_DAYS * 24 * 60 * 60 * 1000

export const getStorySaveKey = (storyId: string, storyText: string) =>
  `storyMixer:saved:${storyId}:${storyText}`

const isGuestStory = (story: SavedStory) => story.ownerId === undefined

const isExpired = (story: SavedStory, now: number) =>
  isGuestStory(story) &&
  typeof story.createdAt === 'number' &&
  now - story.createdAt > LIFETIME_MS

export function getStoredStories(): SavedStory[] {
  return JSON.parse(localStorage.getItem(STORIES_KEY) || '[]')
}

function setStoredStories(stories: SavedStory[]) {
  localStorage.setItem(STORIES_KEY, JSON.stringify(stories))
}

export function getGuestStories() {
  return getStoredStories().filter(isGuestStory)
}

type NewStory = Omit<SavedStory, 'id' | 'createdAt'>

export function addNewStory(newStory: NewStory): SavedStory | null {
  const saveKey = getStorySaveKey(newStory.storyId, newStory.storyText)
  const stories = getStoredStories()
  const isDuplicate =
    localStorage.getItem(saveKey) !== null ||
    stories.some(
      (existing) =>
        existing.storyId === newStory.storyId &&
        existing.storyText === newStory.storyText,
    )

  if (isDuplicate) {
    return null
  }

  const story: SavedStory = {
    ...newStory,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
  }
  setStoredStories([...stories, story])
  localStorage.setItem(saveKey, story.id)
  return story
}

export function removeStoredStory(id: string) {
  setStoredStories(getStoredStories().filter((story) => story.id !== id))
}

export function removeGuestStories() {
  setStoredStories(getStoredStories().filter((story) => !isGuestStory(story)))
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
  setStoredStories(stories.filter((story) => !isExpired(story, now)))
}
