// ABOUTME: Command-line entry point that exports every reading status and note to a dated JSON file.
// ABOUTME: Usage: node scripts/export.ts --out <dir>; requires SUPABASE_DB_URL. Writes <dir>/<UTC date>.json.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { databaseClientConfig } from './catalog/databaseConnection.ts'
import { exportReaderData } from './export/exportReaderData.ts'
import { requireEnv } from './requireEnv.ts'

const USAGE = 'Usage: node scripts/export.ts --out <dir>'

function parseArgs(args: string[]): { outDir: string } {
  let outDir: string | undefined
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) {
      outDir = args[++i]
    } else {
      throw new Error(`Unknown argument "${args[i]}"`)
    }
  }
  if (!outDir) throw new Error(USAGE)
  return { outDir }
}

async function main(): Promise<void> {
  const { outDir } = parseArgs(process.argv.slice(2))
  const databaseUrl = requireEnv('SUPABASE_DB_URL')

  const now = new Date()
  const db = new pg.Client(databaseClientConfig(databaseUrl))
  await db.connect()
  let exported
  try {
    exported = await exportReaderData(db, now)
  } finally {
    await db.end()
  }

  mkdirSync(outDir, { recursive: true })
  const path = join(outDir, `${now.toISOString().slice(0, 10)}.json`)
  writeFileSync(path, `${JSON.stringify(exported, null, 2)}\n`)
  const { statuses, notes } = exported
  console.log(
    `Exported ${statuses.length} ${statuses.length === 1 ? 'status' : 'statuses'} and ` +
      `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} to ${path}`,
  )
}

main().catch((error: unknown) => {
  console.error(`Export failed: ${(error as Error).message}`)
  process.exitCode = 1
})
