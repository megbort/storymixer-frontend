import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import {
  getGuestStories,
  pruneExpiredGuestStories,
  removeGuestStories,
  removeStoredStory,
} from '@/lib/guestStories'
import {
  deleteAllStories,
  deleteStory,
  getPendingUploads,
  listStories,
  uploadLocalStories,
} from '@/lib/savedStories'
import type { SavedStory } from '@/types/story'

export const Route = createFileRoute('/my-stories')({
  component: RouteComponent,
})

type LoadState = 'loading' | 'ready' | 'error'

function RouteComponent() {
  const navigate = useNavigate()
  const { status, user } = useAuth()
  const [stories, setStories] = useState<SavedStory[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingCount, setPendingCount] = useState(0)
  const userId = user?.id

  useEffect(() => {
    setActionError(null)
    setPendingCount(0)

    if (status === 'guest') {
      pruneExpiredGuestStories()
      setStories(getGuestStories())
      setLoadState('ready')
      return
    }

    if (!userId) {
      setLoadState('loading')
      return
    }

    let isCurrent = true
    setLoadState('loading')
    uploadLocalStories(userId)
      .then(listStories)
      .then(
        (saved) => {
          if (isCurrent) {
            setStories(saved)
            setPendingCount(getPendingUploads(userId).length)
            setLoadState('ready')
          }
        },
        () => {
          if (isCurrent) {
            setLoadState('error')
          }
        },
      )
    return () => {
      isCurrent = false
    }
  }, [status, userId])

  const handleDeleteStory = async (storyId: string) => {
    setActionError(null)
    if (userId) {
      try {
        await deleteStory(storyId)
        removeStoredStory(storyId)
      } catch {
        setActionError('Could not delete the story. Please try again.')
        return
      }
    } else {
      removeStoredStory(storyId)
    }
    setStories((prev) => prev.filter((story) => story.id !== storyId))
  }

  const handleDeleteAll = async () => {
    setActionError(null)
    if (userId) {
      try {
        await deleteAllStories()
        stories.forEach((story) => removeStoredStory(story.id))
      } catch {
        setActionError('Could not delete your stories. Please try again.')
        return
      }
    } else {
      removeGuestStories()
    }
    setStories([])
  }

  const handleViewStory = (story: SavedStory) => {
    navigate({
      to: '/results',
      search: {
        storyId: story.storyId,
        formValues: story.formValues,
        isNewStory: false,
      },
    })
  }

  return (
    <div>
      <Button
        onClick={() => navigate({ to: '/' })}
        variant="ghost"
        size="sm"
        className="mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </Button>

      {actionError && (
        <p role="alert" className="text-storymixer-error text-sm mb-4">
          {actionError}
        </p>
      )}

      {loadState === 'ready' && pendingCount > 0 && (
        <p role="status" className="text-storymixer-grey-alt text-sm mb-4">
          {pendingCount === 1
            ? "1 story hasn't synced to your account yet."
            : `${pendingCount} stories haven't synced to your account yet.`}{' '}
          We'll try again next time you visit.
        </p>
      )}

      {loadState === 'loading' && (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      )}

      {loadState === 'error' && (
        <div className="text-center py-12">
          <h1 className="text-3xl font-bold mb-4">My Stories</h1>
          <p role="alert" className="text-storymixer-error">
            Could not load your stories. Please try again later.
          </p>
        </div>
      )}

      {loadState === 'ready' &&
        (stories.length === 0 ? (
          <div className="text-center py-12">
            <h1 className="text-3xl font-bold mb-4">My Stories</h1>
            <p className="text-storymixer-grey-alt">No stories created yet.</p>
          </div>
        ) : (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-3xl font-bold">My Stories</h1>
              <Button
                onClick={() => void handleDeleteAll()}
                variant="destructive"
                size="sm"
              >
                <Trash2 className="w-4 h-4" />
                Delete All
              </Button>
            </div>
            <div className="space-y-3">
              {stories
                .slice()
                .sort((a, b) => b.createdAt - a.createdAt)
                .map((story) => (
                  <div
                    key={story.id}
                    className="p-4 border border-storymixer-grey rounded-lg flex items-center justify-between"
                  >
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg mb-1 text-foreground">
                        {story.title}
                      </h3>
                      <p className="text-storymixer-grey-alt text-sm line-clamp-2 mb-2">
                        {story.storyText}
                      </p>
                      <p className="text-xs text-storymixer-grey">
                        {new Date(story.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="ml-4 shrink-0 flex gap-2">
                      <Button
                        onClick={() => handleViewStory(story)}
                        variant="default"
                      >
                        View Story
                      </Button>
                      <Button
                        onClick={() => void handleDeleteStory(story.id)}
                        variant="ghost"
                        size="sm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ))}
    </div>
  )
}
