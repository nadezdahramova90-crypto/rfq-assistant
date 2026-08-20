import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query, withClient } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export async function runMigrations(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)
  const dir = path.join(__dirname, '..', 'migrations')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    const { rows } = await query<{ id: string }>('SELECT id FROM schema_migrations WHERE id = $1', [file])
    if (rows.length) continue
    const sql = fs.readFileSync(path.join(dir, file), 'utf8')
    await withClient(async (client) => {
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file])
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      }
    })
    console.log(`applied ${file}`)
  }
}

if (process.argv[1]?.includes('migrate')) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
