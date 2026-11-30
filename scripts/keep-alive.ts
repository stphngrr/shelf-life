// ABOUTME: Command-line entry point for the daily keep-alive job: pings Supabase so the project never pauses.
// ABOUTME: Then writes heartbeat.txt in the current repo if its last commit is over 30 days old; the workflow commits it.

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { needsHeartbeat } from './keepAlive/heartbeat.ts'
import { pingSupabase } from './keepAlive/pingSupabase.ts'

const HEARTBEAT_FILE = 'heartbeat.txt'
const DAY_MS = 24 * 60 * 60 * 1000

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing env var ${name}`)
  return value
}

function lastCommitDate(): Date {
  try {
    const output = execFileSync('git', ['log', '-1', '--format=%cI'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return new Date(output.trim())
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: string }
    throw new Error(`Could not read the last commit date: ${stderr?.trim() || message}`, { cause: error })
  }
}

function describeAge(lastCommitAt: Date, now: Date): string {
  const days = Math.floor((now.getTime() - lastCommitAt.getTime()) / DAY_MS)
  return days === 1 ? '1 day' : `${days} days`
}

async function main(): Promise<void> {
  const supabaseUrl = requireEnv('VITE_SUPABASE_URL')
  const publishableKey = requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY')

  await pingSupabase(supabaseUrl, publishableKey)
  console.log('Supabase answered keep_alive')

  const lastCommitAt = lastCommitDate()
  const now = new Date()
  const age = describeAge(lastCommitAt, now)
  if (needsHeartbeat(lastCommitAt, now)) {
    writeFileSync(HEARTBEAT_FILE, `${now.toISOString()}\n`)
    console.log(`Last commit is ${age} old; wrote ${HEARTBEAT_FILE}`)
  } else {
    console.log(`Last commit is ${age} old; no heartbeat needed`)
  }
}

main().catch((error: unknown) => {
  console.error(`Keep-alive failed: ${(error as Error).message}`)
  process.exitCode = 1
})
