import { apiFetch } from '@/lib/api'
import { getStoredStories, removeStoredStory } from '@/lib/guestStories'
import type {
  CreateStoryRequest,
  SavedStory,
  StoryResponse,
} from '@/types/story'

const toSavedStory = (story: StoryResponse): SavedStory => ({
  id: story.id,
  storyId: story.templateId,
  title: story.title,
  storyText: story.result,
  formValues: story.answers,
  createdAt: Date.parse(story.createdAt),
})

const toCreateRequest = (story: SavedStory): CreateStoryRequest => ({
  id: story.id,
  templateId: story.storyId,
  title: story.title,
  result: story.storyText,
  answers: story.formValues,
  createdAt: new Date(story.createdAt).toISOString(),
})

export async function listStories() {
  const stories = await apiFetch<StoryResponse[]>('/stories', { auth: true })
  return stories.map(toSavedStory)
}

export async function saveStory(story: SavedStory) {
  await apiFetch('/stories', {
    method: 'POST',
    body: toCreateRequest(story),
    auth: true,
  })
}

export async function deleteStory(id: string) {
  await apiFetch(`/stories/${id}`, { method: 'DELETE', auth: true })
}

export async function deleteAllStories() {
  await apiFetch('/stories', { method: 'DELETE', auth: true })
}

let pendingUpload: Promise<void> | null = null

const belongsTo = (story: SavedStory, userId: string) =>
  story.ownerId === undefined || story.ownerId === userId

async function uploadEligibleStories(userId: string) {
  const attempted = new Set<string>()
  for (;;) {
    const story = getStoredStories().find(
      (candidate) =>
        !attempted.has(candidate.id) && belongsTo(candidate, userId),
    )
    if (!story) {
      return
    }
    attempted.add(story.id)
    await saveStory(story).then(
      () => removeStoredStory(story.id),
      () => undefined,
    )
  }
}

// Stories in this browser are an outbox: each leaves only once the server has it.
export function uploadLocalStories(userId: string): Promise<void> {
  pendingUpload ??= uploadEligibleStories(userId).finally(() => {
    pendingUpload = null
  })
  return pendingUpload
}
