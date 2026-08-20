import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query } from './db.js'
import { replaceMatrix, type RuleMatrixDto } from './matrixRepository.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function resolveMatrixSeedPath(): string {
  if (process.env.MATRIX_SEED_PATH) {
    return process.env.MATRIX_SEED_PATH
  }

  const dockerPath = '/app/data/defaultMatrix.json'
  if (fs.existsSync(dockerPath)) {
    return dockerPath
  }

  return path.join(__dirname, '..', '..', 'src', 'data', 'defaultMatrix.json')
}

export async function seedMatrixIfEmpty(): Promise<boolean> {
  const { rows } = await query<{ count: string }>('SELECT count(*)::text AS count FROM suppliers')
  if (Number(rows[0].count) > 0) {
    return false
  }

  const matrixPath = resolveMatrixSeedPath()
  const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8')) as RuleMatrixDto
  await replaceMatrix(matrix)
  return true
}

if (process.argv[1]?.includes('seed')) {
  seedMatrixIfEmpty()
    .then((seeded) => {
      console.log(seeded ? 'seeded' : 'already populated')
      process.exit(0)
    })
    .catch((error) => {
      console.error(error)
      process.exit(1)
    })
}
