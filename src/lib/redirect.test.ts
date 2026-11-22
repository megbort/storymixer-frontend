import { describe, expect, it } from 'vitest'
import { parseRedirect } from '@/lib/redirect'

describe('parseRedirect', () => {
  it.each(['/', '/my-stories', '/results?storyId=1'])('keeps %s', (path) => {
    expect(parseRedirect(path)).toBe(path)
  })

  it.each([
    '//evil.com',
    '/\\evil.com',
    'https://evil.com',
    'my-stories',
    '',
    undefined,
    42,
  ])('rejects %s', (value) => {
    expect(parseRedirect(value)).toBeUndefined()
  })
})
