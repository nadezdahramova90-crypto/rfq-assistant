import * as XLSX from 'xlsx'
import type { Supplier, SupplierRule, Exception, RuleMatrix } from './types'

/**
 * Парсинг Excel-файла «Матрица поставщиков и правила выбора».
 * Ожидаемые листы: Правила, Список поставщиков, Контакты поставщиков, Исключения.
 */
export function parseMatrixWorkbook(wb: XLSX.WorkBook): RuleMatrix {
  const sheetNames = wb.SheetNames.map((n) => n.toLowerCase().trim())

  const findSheet = (keywords: string[]) => {
    const idx = sheetNames.findIndex((n) => keywords.some((kw) => n.includes(kw)))
    if (idx === -1) return null
    return wb.Sheets[wb.SheetNames[idx]]
  }

  const rulesSheet = findSheet(['правил', 'rule'])
  const suppliersSheet = findSheet(['спис', 'supplier', 'поставщ', 'завод'])
  const contactsSheet = findSheet(['контакт', 'contact', 'email'])
  const exceptionsSheet = findSheet(['исключ', 'exception', 'спец'])

  if (!contactsSheet && !suppliersSheet) {
    throw new Error('Отсутствует лист «Контакты поставщиков». Проверьте файл.')
  }

  const suppliers = parseSuppliers(contactsSheet, suppliersSheet)
  const rules = rulesSheet ? parseRules(rulesSheet) : []
  const exceptions = exceptionsSheet ? parseExceptions(exceptionsSheet) : []

  return { suppliers, rules, exceptions }
}

/** Парсинг из ArrayBuffer (загрузка файла в браузере) */
export async function parseMatrixFile(file: File): Promise<RuleMatrix> {
  const data = await file.arrayBuffer()
  const wb = XLSX.read(data, { type: 'array' })
  return parseMatrixWorkbook(wb)
}

/** Парсинг из пути (Node.js, для генерации JSON) */
export function parseMatrixFromPath(filePath: string): RuleMatrix {
  const wb = XLSX.readFile(filePath)
  return parseMatrixWorkbook(wb)
}

function parseSuppliers(
  contactsSheet: XLSX.WorkSheet | null,
  suppliersSheet: XLSX.WorkSheet | null,
): Supplier[] {
  const suppliers: Supplier[] = []
  const seen = new Set<string>()

  if (contactsSheet) {
    const rows: (string | number)[][] = XLSX.utils.sheet_to_json(contactsSheet, {
      header: 1,
      defval: '',
    })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || row.length < 2) continue
      const code = String(row[0] ?? '').trim()
      if (!code || seen.has(code)) continue
      seen.add(code)
      suppliers.push({
        code,
        name: code,
        email: String(row[1] ?? '').trim(),
        cc: String(row[2] ?? '').trim(),
        contact: String(row[3] ?? '').trim(),
      })
    }
  }

  if (suppliersSheet) {
    const rows: (string | number)[][] = XLSX.utils.sheet_to_json(suppliersSheet, {
      header: 1,
      defval: '',
    })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || !row[0]) continue
      const code = String(row[0] ?? '').trim()
      if (!code || seen.has(code)) continue
      seen.add(code)
      suppliers.push({ code, name: code, email: '', cc: '', contact: '' })
    }
  }

  return suppliers
}

function parseRules(sheet: XLSX.WorkSheet): SupplierRule[] {
  const rows: (string | number)[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
  })
  const rules: SupplierRule[] = []

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || row.length < 10) continue

    const material = String(row[1] ?? '').trim()
    if (!material) continue

    const supplierCodes = [row[9], row[10], row[11]]
      .map((c) => String(c ?? '').trim())
      .filter((c) => c && c !== '-')

    if (supplierCodes.length === 0) continue

    rules.push({
      id: typeof row[0] === 'number' ? row[0] : parseInt(String(row[0])) || undefined,
      material,
      minLayers: toNum(row[2]),
      maxLayers: toNum(row[3]),
      complexity: String(row[4] ?? 'Нет').trim(),
      thicknessMin: toFloat(row[5]),
      thicknessMax: toFloat(row[6]),
      xout: String(row[7] ?? 'NO').trim().toUpperCase(),
      minArea: toFloat(row[8]),
      supplierCodes,
    })
  }

  return rules
}

function parseExceptions(sheet: XLSX.WorkSheet): Exception[] {
  const rows: (string | number)[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
  })
  const exceptions: Exception[] = []

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || !row[0]) continue

    const condition = String(row[0] ?? '').trim()
    const action = String(row[1] ?? '').trim()
    const explanation = String(row[2] ?? '').trim()
    if (!condition) continue

    const type = detectExceptionType(action)
    if (!type) continue

    const supplierCode = extractSupplierCode(condition)

    exceptions.push({ type, condition, action, explanation, supplierCode })
  }

  return exceptions
}

function detectExceptionType(action: string): Exception['type'] | null {
  const a = action.toLowerCase()
  if (a.includes('исключ') || a.includes('exclude') || a.includes('удали')) {
    return 'exclude_supplier'
  }
  if (a.includes('предупр') || a.includes('warning') || a.includes('показать')) {
    return 'warning'
  }
  if (a.includes('письм') || a.includes('insert') || a.includes('добавить')) {
    return 'email_insert'
  }
  return null
}

function extractSupplierCode(condition: string): string | undefined {
  const match = condition.match(/поставщик\s+(\w+)/i)
  return match?.[1]
}

function toNum(val: string | number): number {
  if (typeof val === 'number') return val
  return parseInt(String(val)) || 0
}

function toFloat(val: string | number): number {
  if (typeof val === 'number') return val
  return parseFloat(String(val).replace(',', '.')) || 0
}
