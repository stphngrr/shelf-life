// ABOUTME: Command-line entry point that fills in books' page counts from Open Library.
// ABOUTME: Usage: node scripts/fill-page-counts.ts [--limit <n>] [--open-library <url>]; requires SUPABASE_DB_URL.

import pg from 'pg'
import { databaseClientConfig } from './catalog/databaseConnection.ts'
import { createOpenLibraryClient } from './openLibrary/client.ts'
import { fillPageCounts } from './openLibrary/fillPageCounts.ts'
import { requireEnv } from './requireEnv.ts'

/**
 * About 6 minutes at Open Library's pace (one request a second; 40 books per batch, plus a median lookup for
 * the ~20% missing from it); the rest wait for the next run. The weekly workflow raises it to cover everything.
 */
const DEFAULT_LIMIT = 1500
const BATCH_SIZE = 40

function parseArgs(args: string[]): { limit: number; openLibraryUrl: string | undefined } {
  let limit = DEFAULT_LIMIT
  let openLibraryUrl: string | undefined
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--limit' && args[i + 1]) {
      const value = args[++i]
      if (!/^[1-9]\d*$/.test(value)) throw new Error(`--limit must be a positive whole number, got "${value}"`)
      limit = Number(value)
    } else if (args[i] === '--open-library' && args[i + 1]) {
      openLibraryUrl = args[++i]
    } else {
      throw new Error(`Unknown argument "${args[i]}"`)
    }
  }
  return { limit, openLibraryUrl }
}

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`

async function main(): Promise<void> {
  const { limit, openLibraryUrl } = parseArgs(process.argv.slice(2))
  const databaseUrl = requireEnv('SUPABASE_DB_URL')
  const openLibrary = createOpenLibraryClient(openLibraryUrl ? { baseUrl: openLibraryUrl, requestGapMs: 0 } : {})

  const db = new pg.Client(databaseClientConfig(databaseUrl))
  await db.connect()
  let summary
  try {
    summary = await fillPageCounts(db, openLibrary, { now: new Date(), limit, batchSize: BATCH_SIZE })
  } finally {
    await db.end()
  }

  console.log(
    `Checked ${plural(summary.checked, 'book')} on Open Library: ${summary.fromEdition} from its edition, ` +
      `${summary.fromMedian} from its work’s editions, ${summary.stillUnknown} still unknown`,
  )
}

main().catch((error: unknown) => {
  console.error(`Fill page counts failed: ${(error as Error).message}`)
  process.exitCode = 1
})
