import type { FeedNotice as Notice } from '../feed/feed-client.ts'
import { Alert } from '../ui/Alert.tsx'

const COPY: Record<Notice, { title: string; body: string }> = {
  delayed: {
    title: 'Live feed delayed',
    body: 'The ships shown may not be where they are now. We’re reconnecting.',
  },
  busy: {
    title: 'The live feed is busy',
    body: 'Too many people are watching right now; try again shortly. We’ll keep trying.',
  },
}

/**
 * Tells the visitor when the ships may not be current: a warning Alert inside a polite live region
 * that stays mounted, so screen readers announce the notice when it appears.
 */
export function FeedNotice({ className, notice }: { className?: string; notice: Notice | null }) {
  const copy = notice ? COPY[notice] : null
  return (
    <output className={className} aria-live="polite" aria-atomic="true">
      {copy ? (
        // The region above announces it; the Alert’s own status role would nest a second one.
        <Alert role="none" color="warning" title={copy.title}>
          {copy.body}
        </Alert>
      ) : null}
    </output>
  )
}
