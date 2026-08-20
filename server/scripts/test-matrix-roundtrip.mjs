import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const serverDir = path.join(__dirname, '..')
const matrixPath = path.join(serverDir, '..', 'src', 'data', 'defaultMatrix.json')

assert.ok(fs.existsSync(matrixPath), 'defaultMatrix.json must exist')
const defaultMatrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8'))
assert.ok(
  Array.isArray(defaultMatrix.suppliers) && defaultMatrix.suppliers.length >= 1,
  'defaultMatrix must have at least one supplier',
)
console.log('ok - defaultMatrix.json offline check')

if (!process.env.DATABASE_URL) {
  console.log('skip - no DATABASE_URL/Postgres')
  process.exit(0)
}

const roundtripScript = `
import { replaceMatrix, getMatrix } from './src/matrixRepository.ts'

const fixture = {
  suppliers: [{ code: 'T1', name: 'Test Supplier', email: 't@example.com', cc: '', contact: '' }],
  rules: [{
    material: 'FR4',
    minLayers: 2,
    maxLayers: 4,
    complexity: 'Нет',
    thicknessMin: 1.2,
    thicknessMax: 2,
    xout: 'NO',
    minArea: 0,
    supplierCodes: ['T1'],
  }],
  exceptions: [],
}

await replaceMatrix(fixture)
const matrix = await getMatrix()
if (matrix.suppliers.length < 1) throw new Error('expected suppliers.length >= 1')
const codes = matrix.rules[0]?.supplierCodes
if (!Array.isArray(codes) || codes.length < 1 || typeof codes[0] !== 'string') {
  throw new Error('expected rules[0].supplierCodes to be a non-empty string array')
}
console.log('ok - matrix roundtrip')
`

const result = spawnSync('npx', ['tsx', '-e', roundtripScript], {
  cwd: serverDir,
  env: process.env,
  encoding: 'utf8',
  shell: true,
})

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
if (output) {
  console.log(output)
}

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}
