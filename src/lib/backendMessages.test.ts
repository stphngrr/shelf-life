// ABOUTME: Tests for explaining failed requests to the reader.
// ABOUTME: Covers paused and unreachable backends, thrown errors, and Supabase's plain-object errors.

import { BackendUnavailableError } from '../data/response.ts'
import { describeRequestError, PAUSED_MESSAGE, UNREACHABLE_MESSAGE } from './backendMessages.ts'

describe('describeRequestError', () => {
  it('explains a paused project', () => {
    expect(describeRequestError(new BackendUnavailableError('paused', 540, null), 'save your change')).toBe(PAUSED_MESSAGE)
  })

  it('explains an unreachable backend', () => {
    expect(describeRequestError(new BackendUnavailableError('unreachable', 0, null), 'save your change')).toBe(
      UNREACHABLE_MESSAGE,
    )
  })

  it('includes a thrown error’s message', () => {
    expect(describeRequestError(new Error('timed out'), 'load the details')).toBe('Could not load the details: timed out')
  })

  it('includes the message of a Supabase error, which is a plain object rather than an Error', () => {
    const postgrestError = {
      code: '23503',
      details: 'Key is not present in table "users".',
      hint: null,
      message: 'insert or update on table "book_statuses" violates foreign key constraint "book_statuses_user_id_fkey"',
    }

    expect(describeRequestError(postgrestError, 'save your change')).toBe(
      'Could not save your change: insert or update on table "book_statuses" violates foreign key constraint "book_statuses_user_id_fkey"',
    )
  })

  it('falls back to the value itself for anything else', () => {
    expect(describeRequestError('offline', 'save your change')).toBe('Could not save your change: offline')
  })
})
