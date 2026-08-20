import { Hono } from 'hono'
import { query, withClient } from '../db.js'
import { parseMatrixBuffer } from '../matrixImport.js'
import { getMatrix, replaceMatrix } from '../matrixRepository.js'
import { requireUser } from './auth.js'

type MatrixEnv = {
  Variables: {
    userId: string
  }
}

type MatrixImportRow = {
  id: string
  uploaded_by: string
  uploader_name: string
  source_file_name: string
  status: string
  summary_json: Record<string, unknown>
  created_at: string
}

async function insertMatrixImport(
  userId: string,
  sourceFileName: string,
  status: 'success' | 'error',
  summary: Record<string, unknown>,
): Promise<void> {
  await query(
    `INSERT INTO matrix_imports (uploaded_by, source_file_name, status, summary_json)
     VALUES ($1, $2, $3, $4)`,
    [userId, sourceFileName, status, JSON.stringify(summary)],
  )
}

export const matrixRoutes = new Hono<MatrixEnv>()

matrixRoutes.use('*', requireUser)

matrixRoutes.get('/', async (c) => {
  const matrix = await getMatrix()
  return c.json(matrix)
})

matrixRoutes.post('/import', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.parseBody()
  const file = body.file

  if (!file || typeof file === 'string') {
    return c.json({ error: 'Выберите файл Excel для загрузки' }, 400)
  }

  const sourceFileName = file.name || 'matrix.xlsx'
  const buffer = Buffer.from(await file.arrayBuffer())

  let matrix
  try {
    matrix = parseMatrixBuffer(buffer)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось разобрать файл Excel'
    await insertMatrixImport(userId, sourceFileName, 'error', { error: message })
    return c.json({ error: message }, 400)
  }

  const summary = {
    suppliers: matrix.suppliers.length,
    rules: matrix.rules.length,
    exceptions: matrix.exceptions.length,
  }

  try {
    await withClient(async (client) => {
      await replaceMatrix(matrix, client)
    })
    await insertMatrixImport(userId, sourceFileName, 'success', summary)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Не удалось сохранить матрицу в базу данных'
    await insertMatrixImport(userId, sourceFileName, 'error', { error: message, ...summary })
    return c.json({ error: message }, 400)
  }

  return c.json({ matrix, summary })
})

matrixRoutes.get('/imports', async (c) => {
  const { rows } = await query<MatrixImportRow>(
    `SELECT
       mi.id,
       mi.uploaded_by,
       u.name AS uploader_name,
       mi.source_file_name,
       mi.status,
       mi.summary_json,
       mi.created_at
     FROM matrix_imports mi
     JOIN users u ON u.id = mi.uploaded_by
     ORDER BY mi.created_at DESC
     LIMIT 50`,
  )

  return c.json({
    imports: rows.map((row) => ({
      id: row.id,
      uploadedBy: row.uploaded_by,
      uploaderName: row.uploader_name,
      sourceFileName: row.source_file_name,
      status: row.status,
      summary: row.summary_json,
      createdAt: row.created_at,
    })),
  })
})
