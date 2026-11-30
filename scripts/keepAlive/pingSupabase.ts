// ABOUTME: Calls the keep_alive() database function through the Supabase API, as the browser app would.
// ABOUTME: Throws a descriptive error if Supabase is unreachable, paused, or answers anything but true.

import { PROJECT_PAUSED_STATUS } from '../../src/data/response.ts'
import { describeFetchError } from '../describeFetchError.ts'

const PING_TIMEOUT_MS = 30_000

export async function pingSupabase(supabaseUrl: string, publishableKey: string): Promise<void> {
  let response: Response
  try {
    response = await fetch(`${supabaseUrl}/rest/v1/rpc/keep_alive`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    })
  } catch (error) {
    throw new Error(`Could not reach Supabase at ${supabaseUrl}: ${describeFetchError(error)}`, { cause: error })
  }

  const body = await response.text()
  if (response.status === PROJECT_PAUSED_STATUS) {
    throw new Error('The Supabase project is paused; restore it from the Supabase dashboard')
  }
  if (!response.ok) throw new Error(`keep_alive returned HTTP ${response.status}: ${body}`)
  if (body.trim() !== 'true') throw new Error(`keep_alive returned ${body}, expected true`)
}
