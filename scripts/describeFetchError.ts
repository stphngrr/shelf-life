// ABOUTME: Describes a failed fetch() for command-line scripts, including the underlying system error.
// ABOUTME: Node reports network failures as "fetch failed", with the useful code (e.g. ECONNREFUSED) on its cause.

/** Node's fetch reports network failures as "fetch failed", with the system error code on its cause. */
export function describeFetchError(error: unknown): string {
  const { message, cause } = error as Error & { cause?: { code?: string; message?: string } }
  const detail = cause?.code ?? cause?.message
  return detail ? `${message} (${detail})` : message
}
