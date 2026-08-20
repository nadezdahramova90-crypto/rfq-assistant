import type pg from 'pg'
import { query, withClient } from './db.js'

export type SupplierDto = {
  code: string
  name: string
  email: string
  cc: string
  contact: string
}

export type SupplierRuleDto = {
  id?: number
  material: string
  minLayers: number
  maxLayers: number
  complexity: string
  thicknessMin: number
  thicknessMax: number
  xout: string
  minArea: number
  supplierCodes: string[]
}

export type ExceptionDto = {
  type: 'exclude_supplier' | 'warning' | 'email_insert'
  condition: string
  action: string
  explanation: string
  supplierCode?: string
}

export type RuleMatrixDto = {
  suppliers: SupplierDto[]
  rules: SupplierRuleDto[]
  exceptions: ExceptionDto[]
}

type SupplierRow = {
  code: string
  name: string
  email: string | null
  cc: string | null
  contact: string | null
}

type RuleRow = {
  material: string
  min_layers: number
  max_layers: number
  complexity: string
  thickness_min: string
  thickness_max: string
  xout: string
  min_area: string
  priority: number
  supplier_code: string
}

type ExceptionRow = {
  type: string
  condition: string
  action: string
  explanation: string
  supplier_code: string | null
}

function num(value: string | number): number {
  return typeof value === 'number' ? value : Number(value)
}

function ruleIdentityKey(row: {
  material: string
  min_layers: number
  max_layers: number
  complexity: string
  thickness_min: string | number
  thickness_max: string | number
  xout: string
  min_area: string | number
}): string {
  return [
    row.material,
    row.min_layers,
    row.max_layers,
    row.complexity,
    num(row.thickness_min),
    num(row.thickness_max),
    row.xout,
    num(row.min_area),
  ].join('|')
}

async function replaceMatrixWithClient(matrix: RuleMatrixDto, client: pg.PoolClient): Promise<void> {
  await client.query('BEGIN')
  try {
    await client.query('DELETE FROM supplier_rules')
    await client.query('DELETE FROM exceptions')
    await client.query('DELETE FROM suppliers')

    const codeToId = new Map<string, string>()
    for (const supplier of matrix.suppliers) {
      const { rows } = await client.query<{ id: string; code: string }>(
        `INSERT INTO suppliers (code, name, email, cc, contact)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, code`,
        [supplier.code, supplier.name, supplier.email, supplier.cc, supplier.contact],
      )
      codeToId.set(rows[0].code, rows[0].id)
    }

    for (const rule of matrix.rules) {
      for (let index = 0; index < rule.supplierCodes.length; index++) {
        const supplierCode = rule.supplierCodes[index]
        const supplierId = codeToId.get(supplierCode)
        if (!supplierId) {
          throw new Error(`Неизвестный код поставщика: ${supplierCode}`)
        }
        await client.query(
          `INSERT INTO supplier_rules (
             material, min_layers, max_layers, complexity,
             thickness_min, thickness_max, xout, min_area, priority, supplier_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            rule.material,
            rule.minLayers,
            rule.maxLayers,
            rule.complexity,
            rule.thicknessMin,
            rule.thicknessMax,
            rule.xout,
            rule.minArea,
            index + 1,
            supplierId,
          ],
        )
      }
    }

    for (const exception of matrix.exceptions) {
      const supplierId = exception.supplierCode
        ? codeToId.get(exception.supplierCode) ?? null
        : null
      await client.query(
        `INSERT INTO exceptions (type, condition, action, explanation, supplier_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [exception.type, exception.condition, exception.action, exception.explanation, supplierId],
      )
    }

    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

export async function replaceMatrix(matrix: RuleMatrixDto, client?: pg.PoolClient): Promise<void> {
  if (client) {
    await replaceMatrixWithClient(matrix, client)
    return
  }
  await withClient((poolClient) => replaceMatrixWithClient(matrix, poolClient))
}

export async function getMatrix(): Promise<RuleMatrixDto> {
  const { rows: supplierRows } = await query<SupplierRow>(
    `SELECT code, name, email, cc, contact
     FROM suppliers
     ORDER BY code`,
  )

  const { rows: ruleRows } = await query<RuleRow>(
    `SELECT
       sr.material,
       sr.min_layers,
       sr.max_layers,
       sr.complexity,
       sr.thickness_min,
       sr.thickness_max,
       sr.xout,
       sr.min_area,
       sr.priority,
       s.code AS supplier_code
     FROM supplier_rules sr
     JOIN suppliers s ON s.id = sr.supplier_id
     ORDER BY sr.material, sr.min_layers, sr.max_layers, sr.complexity,
              sr.thickness_min, sr.thickness_max, sr.xout, sr.min_area, sr.priority`,
  )

  const groupedRules = new Map<string, SupplierRuleDto>()
  const priorityEntries = new Map<string, Array<{ priority: number; code: string }>>()

  for (const row of ruleRows) {
    const key = ruleIdentityKey(row)
    if (!groupedRules.has(key)) {
      groupedRules.set(key, {
        material: row.material,
        minLayers: row.min_layers,
        maxLayers: row.max_layers,
        complexity: row.complexity,
        thicknessMin: num(row.thickness_min),
        thicknessMax: num(row.thickness_max),
        xout: row.xout,
        minArea: num(row.min_area),
        supplierCodes: [],
      })
      priorityEntries.set(key, [])
    }
    priorityEntries.get(key)!.push({ priority: row.priority, code: row.supplier_code })
  }

  const rules: SupplierRuleDto[] = []
  for (const [key, rule] of groupedRules) {
    const entries = priorityEntries.get(key)!.sort((a, b) => a.priority - b.priority)
    rule.supplierCodes = entries.map((entry) => entry.code)
    rules.push(rule)
  }

  const { rows: exceptionRows } = await query<ExceptionRow>(
    `SELECT
       e.type,
       e.condition,
       e.action,
       e.explanation,
       s.code AS supplier_code
     FROM exceptions e
     LEFT JOIN suppliers s ON s.id = e.supplier_id
     ORDER BY e.type, e.condition`,
  )

  return {
    suppliers: supplierRows.map((row) => ({
      code: row.code,
      name: row.name,
      email: row.email ?? '',
      cc: row.cc ?? '',
      contact: row.contact ?? '',
    })),
    rules,
    exceptions: exceptionRows.map((row) => ({
      type: row.type as ExceptionDto['type'],
      condition: row.condition,
      action: row.action,
      explanation: row.explanation,
      ...(row.supplier_code ? { supplierCode: row.supplier_code } : {}),
    })),
  }
}
