import { Hono } from 'hono'
import { query } from '../db.js'
import { requireUser } from './auth.js'

type RfqLogsEnv = {
  Variables: {
    userId: string
  }
}

type RfqLogStatus = 'sent' | 'generated' | 'error'

type RfqParamsBody = {
  fileName?: string
  orderType?: string
  material?: string
  layers?: number
  thickness?: number
  isIpcClass3?: boolean
  isSolderMask01?: boolean
  isComplex?: boolean
  area?: number
  xOut?: boolean
  notesRaw?: string
  orderNumber?: string
}

type CreateRfqLogBody = {
  fileName?: string
  params?: RfqParamsBody
  selectedSuppliers?: string[]
  emailBody?: string
  emailSubject?: string
  status?: RfqLogStatus
  errorMessage?: string
}

type RfqLogRow = {
  id: string
  user_id: string
  user_name: string
  file_name: string
  order_number: string | null
  params_json: RfqParamsBody
  selected_suppliers_json: string[]
  email_subject: string
  email_body: string
  status: string
  error_message: string | null
  created_at: string
}

function mapLogRow(row: RfqLogRow) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    fileName: row.file_name,
    orderNumber: row.order_number ?? '',
    params: row.params_json,
    selectedSuppliers: row.selected_suppliers_json,
    emailSubject: row.email_subject,
    emailBody: row.email_body,
    status: row.status,
    errorMessage: row.error_message ?? undefined,
    createdAt: row.created_at,
    timestamp: new Date(row.created_at).toLocaleString('ru-RU'),
  }
}

export const rfqLogRoutes = new Hono<RfqLogsEnv>()

rfqLogRoutes.use('*', requireUser)

rfqLogRoutes.post('/', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<CreateRfqLogBody>()

  const fileName = body.fileName?.trim()
  if (!fileName) {
    return c.json({ error: 'Укажите имя файла RFQ' }, 400)
  }

  const status = body.status
  if (!status || !['sent', 'generated', 'error'].includes(status)) {
    return c.json({ error: 'Укажите корректный статус записи' }, 400)
  }

  const params = body.params ?? {}
  const selectedSuppliers = body.selectedSuppliers ?? []
  const emailSubject = body.emailSubject?.trim() ?? ''
  const emailBody = body.emailBody ?? ''
  const orderNumber = params.orderNumber?.trim() || null

  const { rows } = await query<{ id: string }>(
    `INSERT INTO rfq_logs (
       user_id, file_name, order_number, params_json, selected_suppliers_json,
       email_subject, email_body, status, error_message
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      userId,
      fileName,
      orderNumber,
      JSON.stringify(params),
      JSON.stringify(selectedSuppliers),
      emailSubject,
      emailBody,
      status,
      body.errorMessage ?? null,
    ],
  )

  return c.json({ id: rows[0].id }, 201)
})

rfqLogRoutes.get('/', async (c) => {
  const fileName = c.req.query('fileName')?.trim()
  const userId = c.req.query('userId')?.trim()
  const from = c.req.query('from')?.trim()
  const to = c.req.query('to')?.trim()

  const conditions: string[] = []
  const params: unknown[] = []

  if (fileName) {
    params.push(`%${fileName}%`)
    conditions.push(`rl.file_name ILIKE $${params.length}`)
  }
  if (userId) {
    params.push(userId)
    conditions.push(`rl.user_id = $${params.length}`)
  }
  if (from) {
    params.push(from)
    conditions.push(`rl.created_at >= $${params.length}::timestamptz`)
  }
  if (to) {
    params.push(to)
    conditions.push(`rl.created_at <= $${params.length}::timestamptz`)
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const { rows } = await query<RfqLogRow>(
    `SELECT
       rl.id,
       rl.user_id,
       u.name AS user_name,
       rl.file_name,
       rl.order_number,
       rl.params_json,
       rl.selected_suppliers_json,
       rl.email_subject,
       rl.email_body,
       rl.status,
       rl.error_message,
       rl.created_at
     FROM rfq_logs rl
     JOIN users u ON u.id = rl.user_id
     ${where}
     ORDER BY rl.created_at DESC
     LIMIT 200`,
    params,
  )

  return c.json({ logs: rows.map(mapLogRow) })
})
