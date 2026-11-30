// ABOUTME: Decides when the keep-alive job commits a heartbeat to keep scheduled workflows enabled.
// ABOUTME: GitHub disables them after 60 days without repository activity; we commit after 30 to leave margin.

export const HEARTBEAT_AFTER_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export function needsHeartbeat(lastCommitAt: Date, now: Date): boolean {
  if (Number.isNaN(lastCommitAt.getTime())) throw new Error('Invalid last commit date')
  return now.getTime() - lastCommitAt.getTime() > HEARTBEAT_AFTER_DAYS * DAY_MS
}
