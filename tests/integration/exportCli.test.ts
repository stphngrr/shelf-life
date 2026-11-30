// ABOUTME: Integration tests for the `export` command-line script.
// ABOUTME: Runs the real script as a child process against the local database, writing into a temp directory.

import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fixtureEntries, runImport } from './catalogFixtures.ts'
import { createTestUser, resetDatabase, sql } from './supabase.ts'

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url))

interface CliResult {
  code: number
  stdout: string
  stderr: string
}

function runCli(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  return new Promise((resolve) => {
    execFile(process.execPath, ['scripts/export.ts', ...args], { cwd: PROJECT_ROOT, env }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code as number) : 0, stdout, stderr })
    })
  })
}

describe('export CLI', () => {
  let outDir: string

  beforeEach(async () => {
    await resetDatabase()
    await runImport(fixtureEntries)
    const { user } = await createTestUser()
    await sql(
      `insert into public.book_statuses (user_id, book_id, status)
       select $1, book_id, 'want_to_read' from public.list_entries where source_key = '2025:31'`,
      [user.id],
    )
    outDir = join(mkdtempSync(join(tmpdir(), 'shelf-life-export-')), 'exports')
  })

  afterEach(() => {
    rmSync(join(outDir, '..'), { recursive: true, force: true })
  })

  it('writes the statuses to a file named for the UTC date, creating the directory', async () => {
    const before = new Date()

    const result = await runCli(['--out', outDir])

    const [fileName] = readdirSync(outDir)
    const path = join(outDir, fileName)
    expect(result).toEqual({ code: 0, stdout: `Exported 1 status and 0 notes to ${path}\n`, stderr: '' })
    expect(fileName).toBe(`${before.toISOString().slice(0, 10)}.json`)
    const contents = readFileSync(path, 'utf8')
    expect(contents.endsWith('}\n')).toBe(true)
    const exported = JSON.parse(contents)
    expect(exported.statuses).toHaveLength(1)
    expect(exported.statuses[0]).toMatchObject({ title: 'Baldwin: A Love Story', status: 'want_to_read' })
  })

  it('requires an output directory', async () => {
    const result = await runCli([])

    expect(result).toEqual({ code: 1, stdout: '', stderr: 'Export failed: Usage: node scripts/export.ts --out <dir>\n' })
  })

  it('rejects an unknown argument', async () => {
    const result = await runCli(['--out', outDir, '--verbose'])

    expect(result).toEqual({ code: 1, stdout: '', stderr: 'Export failed: Unknown argument "--verbose"\n' })
    expect(existsSync(outDir)).toBe(false)
  })

  it('names a missing setting and writes nothing', async () => {
    const env = { ...process.env }
    delete env.SUPABASE_DB_URL

    const result = await runCli(['--out', outDir], env)

    expect(result).toEqual({ code: 1, stdout: '', stderr: 'Export failed: Missing env var SUPABASE_DB_URL\n' })
    expect(existsSync(outDir)).toBe(false)
  })
})
