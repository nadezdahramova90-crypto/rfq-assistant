import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sqlPath = path.join(__dirname, '..', 'migrations', '001_init.sql')

assert.ok(fs.existsSync(sqlPath), '001_init.sql must exist')
const sql = fs.readFileSync(sqlPath, 'utf8')
for (const table of [
  'users',
  'sessions',
  'suppliers',
  'supplier_rules',
  'exceptions',
  'rfq_logs',
  'matrix_imports',
  'schema_migrations',
]) {
  assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`, 'i'), `missing ${table}`)
}
console.log('ok - 001_init.sql declares all tables')
