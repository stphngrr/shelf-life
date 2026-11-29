// ABOUTME: Tests for choosing how scripts connect to Postgres: plaintext locally, verified TLS elsewhere.
// ABOUTME: Guards against sending the database password unencrypted to a hosted database.
// @vitest-environment node

import { readFileSync } from 'node:fs'
import { databaseClientConfig, isLocalDatabaseUrl } from './databaseConnection.ts'

const SUPABASE_ROOT_CA = readFileSync(new URL('../../supabase/prod-ca-2021.crt', import.meta.url), 'utf8')
const POOLER_URL = 'postgresql://postgres.abc:secret@aws-0-us-east-2.pooler.supabase.com:5432/postgres'

describe('isLocalDatabaseUrl', () => {
  it.each(['postgresql://postgres:postgres@127.0.0.1:54322/postgres', 'postgresql://u:p@localhost:5432/db'])(
    'treats %s as local',
    (url) => {
      expect(isLocalDatabaseUrl(url)).toBe(true)
    },
  )

  it('treats a hosted database as not local', () => {
    expect(isLocalDatabaseUrl(POOLER_URL)).toBe(false)
  })
})

describe('databaseClientConfig', () => {
  it('connects to the local stack without TLS', () => {
    const url = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

    expect(databaseClientConfig(url)).toEqual({ connectionString: url })
  })

  it('requires TLS verified against the Supabase root CA for a hosted database', () => {
    expect(databaseClientConfig(POOLER_URL)).toEqual({
      connectionString: POOLER_URL,
      ssl: { ca: SUPABASE_ROOT_CA, rejectUnauthorized: true },
    })
  })

  it('ignores TLS settings in the URL, which could weaken verification', () => {
    const config = databaseClientConfig(`${POOLER_URL}?sslmode=no-verify`)

    expect(config.connectionString).toBe(POOLER_URL)
    expect(config.ssl).toEqual({ ca: SUPABASE_ROOT_CA, rejectUnauthorized: true })
  })
})
