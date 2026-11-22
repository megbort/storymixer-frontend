// Rejects //host and /\host, which browsers treat as other origins.
export function parseRedirect(value: unknown): string | undefined {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value)
    ? value
    : undefined
}
