// ABOUTME: Decides how scripts connect to Postgres: plaintext to the local stack, verified TLS to anything else.
// ABOUTME: Hosted Supabase certificates chain to Supabase's own root CA, which is kept in supabase/prod-ca-2021.crt.

import { readFileSync } from 'node:fs'
import type { ClientConfig } from 'pg'

const LOCAL_DATABASE_HOSTS = ['127.0.0.1', 'localhost']
const SUPABASE_ROOT_CA_FILE = new URL('../../supabase/prod-ca-2021.crt', import.meta.url)
/** Connection-string parameters that pg would let override the TLS settings below. */
const TLS_URL_PARAMETERS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey']

export function isLocalDatabaseUrl(url: string): boolean {
  return LOCAL_DATABASE_HOSTS.includes(new URL(url).hostname)
}

export function databaseClientConfig(url: string): ClientConfig {
  if (isLocalDatabaseUrl(url)) return { connectionString: url }

  const connectionString = new URL(url)
  for (const parameter of TLS_URL_PARAMETERS) connectionString.searchParams.delete(parameter)
  return {
    connectionString: connectionString.toString(),
    ssl: { ca: readFileSync(SUPABASE_ROOT_CA_FILE, 'utf8'), rejectUnauthorized: true },
  }
}
