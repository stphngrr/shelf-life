// ABOUTME: Reads a required environment variable for command-line scripts.
// ABOUTME: Throws an error naming the variable when it is missing or empty.

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing env var ${name}`)
  return value
}
