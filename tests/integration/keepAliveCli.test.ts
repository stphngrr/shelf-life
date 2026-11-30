// ABOUTME: Integration tests for the `keep-alive` command-line script.
// ABOUTME: Runs the real script against local Supabase, in throwaway git repos with backdated commits.

import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../../scripts/keep-alive.ts', import.meta.url))
const DAY_MS = 24 * 60 * 60 * 1000

interface CliResult {
  code: number
  stdout: string
  stderr: string
}

function runCli(cwd: string, env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT], { cwd, env }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code as number) : 0, stdout, stderr })
    })
  })
}

/** Creates a git repo whose only commit is `daysAgo` days old. */
function repoWithCommitDaysAgo(daysAgo: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-life-keep-alive-'))
  const date = new Date(Date.now() - daysAgo * DAY_MS).toISOString()
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: dir,
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    })
  git('init', '--quiet')
  git('commit', '--quiet', '--allow-empty', '-m', 'Only commit')
  return dir
}

function envWithSupabaseUrl(url: string): NodeJS.ProcessEnv {
  return { ...process.env, VITE_SUPABASE_URL: url }
}

describe('keep-alive CLI', () => {
  const repos: string[] = []
  let server: Server
  let serverUrl: string
  let unreachableUrl: string

  function repo(daysAgo: number): string {
    const dir = repoWithCommitDaysAgo(daysAgo)
    repos.push(dir)
    return dir
  }

  beforeAll(async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    unreachableUrl = `http://127.0.0.1:${(closed.address() as AddressInfo).port}`
    await new Promise((resolve) => closed.close(resolve))

    server = createServer((request, response) => {
      if (request.url === '/paused/rest/v1/rpc/keep_alive') {
        response.writeHead(540).end('Project paused')
      } else if (request.url === '/wrong-answer/rest/v1/rpc/keep_alive') {
        response.writeHead(200, { 'content-type': 'application/json' }).end('false')
      } else if (request.url === '/broken/rest/v1/rpc/keep_alive') {
        response.writeHead(500).end('Internal error')
      } else {
        response.writeHead(404).end()
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    serverUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
    for (const dir of repos) rmSync(dir, { recursive: true, force: true })
  })

  it('pings Supabase and writes no heartbeat after a recent commit', async () => {
    const dir = repo(1)

    const result = await runCli(dir)

    expect(result).toEqual({
      code: 0,
      stdout: 'Supabase answered keep_alive\nLast commit is 1 day old; no heartbeat needed\n',
      stderr: '',
    })
    expect(existsSync(join(dir, 'heartbeat.txt'))).toBe(false)
  })

  it('writes a heartbeat when the last commit is more than 30 days old', async () => {
    const dir = repo(40)
    const before = Date.now()

    const result = await runCli(dir)

    expect(result).toEqual({
      code: 0,
      stdout: 'Supabase answered keep_alive\nLast commit is 40 days old; wrote heartbeat.txt\n',
      stderr: '',
    })
    const written = new Date(readFileSync(join(dir, 'heartbeat.txt'), 'utf8').trim())
    expect(written.getTime()).toBeGreaterThanOrEqual(before - 1000)
    expect(written.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('fails loudly and writes no heartbeat when Supabase is unreachable', async () => {
    const dir = repo(40)

    const result = await runCli(dir, envWithSupabaseUrl(unreachableUrl))

    expect(result.code).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toBe(`Keep-alive failed: Could not reach Supabase at ${unreachableUrl}: fetch failed (ECONNREFUSED)\n`)
    expect(existsSync(join(dir, 'heartbeat.txt'))).toBe(false)
  })

  it('explains when the project is paused', async () => {
    const result = await runCli(repo(1), envWithSupabaseUrl(`${serverUrl}/paused`))

    expect(result.code).toBe(1)
    expect(result.stderr).toBe(
      'Keep-alive failed: The Supabase project is paused; restore it from the Supabase dashboard\n',
    )
  })

  it('fails on an error response, showing the body', async () => {
    const result = await runCli(repo(1), envWithSupabaseUrl(`${serverUrl}/broken`))

    expect(result.code).toBe(1)
    expect(result.stderr).toBe('Keep-alive failed: keep_alive returned HTTP 500: Internal error\n')
  })

  it('fails when keep_alive answers anything but true', async () => {
    const result = await runCli(repo(1), envWithSupabaseUrl(`${serverUrl}/wrong-answer`))

    expect(result.code).toBe(1)
    expect(result.stderr).toBe('Keep-alive failed: keep_alive returned false, expected true\n')
  })

  it('names a missing setting', async () => {
    const env = { ...process.env }
    delete env.VITE_SUPABASE_PUBLISHABLE_KEY

    const result = await runCli(repo(1), env)

    expect(result.code).toBe(1)
    expect(result.stderr).toBe('Keep-alive failed: Missing env var VITE_SUPABASE_PUBLISHABLE_KEY\n')
  })

  it('fails outside a git repository, after pinging', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'shelf-life-keep-alive-'))
    repos.push(dir)

    const result = await runCli(dir)

    expect(result.code).toBe(1)
    expect(result.stdout).toBe('Supabase answered keep_alive\n')
    expect(result.stderr).toMatch(/^Keep-alive failed: Could not read the last commit date: /)
  })
})
