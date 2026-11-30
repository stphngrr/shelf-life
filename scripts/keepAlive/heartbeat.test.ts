// ABOUTME: Tests for deciding when the keep-alive job commits a heartbeat.
// ABOUTME: GitHub disables scheduled workflows in repos with no activity for 60 days; we commit after 30.

import { needsHeartbeat } from './heartbeat.ts'

const NOW = new Date('2026-12-31T12:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000

function daysBeforeNow(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS)
}

describe('needsHeartbeat', () => {
  it('is not needed after a recent commit', () => {
    expect(needsHeartbeat(daysBeforeNow(1), NOW)).toBe(false)
  })

  it('is not needed when the last commit is exactly 30 days old', () => {
    expect(needsHeartbeat(daysBeforeNow(30), NOW)).toBe(false)
  })

  it('is needed once the last commit is more than 30 days old', () => {
    expect(needsHeartbeat(new Date(daysBeforeNow(30).getTime() - 1000), NOW)).toBe(true)
  })

  it('is needed long after the last commit', () => {
    expect(needsHeartbeat(daysBeforeNow(59), NOW)).toBe(true)
  })

  it('rejects an invalid commit date rather than guessing', () => {
    expect(() => needsHeartbeat(new Date('not a date'), NOW)).toThrow('Invalid last commit date')
  })
})
