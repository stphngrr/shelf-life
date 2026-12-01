// ABOUTME: Integration tests for the `fill-page-counts` command-line script.
// ABOUTME: Runs the real script against the local database and a local server replaying recorded Open Library responses.

import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { RECORDED_ISBNS, startOpenLibraryServer, type OpenLibraryServer } from './openLibraryServer.ts'
import { resetDatabase, sql } from './supabase.ts'

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url))

interface CliResult {
  code: number
  stdout: string
  stderr: string
}

function runCli(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  return new Promise((resolve) => {
    execFile(process.execPath, ['scripts/fill-page-counts.ts', ...args], { cwd: PROJECT_ROOT, env }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code as number) : 0, stdout, stderr })
    })
  })
}

describe('fill-page-counts CLI', () => {
  let openLibrary: OpenLibraryServer

  beforeAll(async () => {
    openLibrary = await startOpenLibraryServer()
  })

  afterAll(async () => {
    await openLibrary.close()
  })

  beforeEach(async () => {
    openLibrary.reset()
    await resetDatabase()
    for (const [title, isbn] of [
      ['Baldwin', RECORDED_ISBNS.edition688],
      ['Wide Wide Sea', RECORDED_ISBNS.median400],
      ['Vulture', RECORDED_ISBNS.unknown],
    ]) {
      await sql("insert into public.books (title, author, isbn13) values ($1, 'An Author', $2)", [title, isbn])
    }
  })

  it('fills in page counts and prints a summary', async () => {
    const result = await runCli(['--open-library', openLibrary.url])

    expect(result).toEqual({
      code: 0,
      stdout:
        'Checked 3 books on Open Library: 1 from its edition, 1 from its work’s editions, 1 still unknown\n',
      stderr: '',
    })
    expect(await sql('select title, page_count from public.books order by title')).toEqual([
      { title: 'Baldwin', page_count: 688 },
      { title: 'Vulture', page_count: null },
      { title: 'Wide Wide Sea', page_count: 400 },
    ])
  })

  it('checks at most --limit books', async () => {
    const result = await runCli(['--open-library', openLibrary.url, '--limit', '1'])

    expect(result.stdout).toMatch(/^Checked 1 book on Open Library: /)
  })

  it.each([
    [['--limit', 'lots'], 'Fill page counts failed: --limit must be a positive whole number, got "lots"'],
    [['--verbose'], 'Fill page counts failed: Unknown argument "--verbose"'],
  ])('rejects %j', async (args, message) => {
    const result = await runCli(args)

    expect(result).toEqual({ code: 1, stdout: '', stderr: `${message}\n` })
  })

  it('names a missing setting', async () => {
    const env = { ...process.env }
    delete env.SUPABASE_DB_URL

    const result = await runCli(['--open-library', openLibrary.url], env)

    expect(result).toEqual({ code: 1, stdout: '', stderr: 'Fill page counts failed: Missing env var SUPABASE_DB_URL\n' })
  })
})
