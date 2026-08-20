import pg from 'pg'

const PG_CONNECTION_CODES = new Set([
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '57P01',
  '57P03',
])

const NODE_CONNECTION_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNRESET', 'EPIPE'])

function hasConnectionCode(code: string | undefined): boolean {
  return code !== undefined && (PG_CONNECTION_CODES.has(code) || NODE_CONNECTION_CODES.has(code))
}

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false

  if (err instanceof pg.DatabaseError) {
    return hasConnectionCode(err.code)
  }

  const code = 'code' in err && typeof err.code === 'string' ? err.code : undefined
  return hasConnectionCode(code)
}
