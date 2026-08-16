/**
 * Генерация defaultMatrix.json из Excel-файла.
 * Запуск: node scripts/generate-matrix-json.mjs
 */
import XLSX from 'xlsx'
import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const xlsxPath = join(root, 'data', 'Матрица поставщиков и правила выбора.xlsx')
const outDir = join(root, 'src', 'data')
const outPath = join(outDir, 'defaultMatrix.json')

const wb = XLSX.read(readFileSync(xlsxPath))
const matrix = parseMatrixWorkbook(wb)

mkdirSync(outDir, { recursive: true })
writeFileSync(outPath, JSON.stringify(matrix, null, 2), 'utf-8')

console.log(`✅ Сгенерирован ${outPath}`)
console.log(`   Поставщиков: ${matrix.suppliers.length}`)
console.log(`   Правил: ${matrix.rules.length}`)
console.log(`   Исключений: ${matrix.exceptions.length}`)

/* ---- inline parser (same logic as matrixParser.ts) ---- */

function parseMatrixWorkbook(wb) {
  const sheetNames = wb.SheetNames.map((n) => n.toLowerCase().trim())
  const findSheet = (keywords) => {
    const idx = sheetNames.findIndex((n) => keywords.some((kw) => n.includes(kw)))
    return idx === -1 ? null : wb.Sheets[wb.SheetNames[idx]]
  }

  const rulesSheet = findSheet(['правил', 'rule'])
  const suppliersSheet = findSheet(['спис', 'supplier', 'поставщ', 'завод'])
  const contactsSheet = findSheet(['контакт', 'contact', 'email'])
  const exceptionsSheet = findSheet(['исключ', 'exception', 'спец'])

  return {
    suppliers: parseSuppliers(contactsSheet, suppliersSheet),
    rules: rulesSheet ? parseRules(rulesSheet) : [],
    exceptions: exceptionsSheet ? parseExceptions(exceptionsSheet) : [],
  }
}

function parseSuppliers(contactsSheet, suppliersSheet) {
  const suppliers = []
  const seen = new Set()

  if (contactsSheet) {
    const rows = XLSX.utils.sheet_to_json(contactsSheet, { header: 1, defval: '' })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || row.length < 2) continue
      const code = String(row[0] ?? '').trim()
      if (!code || seen.has(code)) continue
      seen.add(code)
      suppliers.push({
        code, name: code,
        email: String(row[1] ?? '').trim(),
        cc: String(row[2] ?? '').trim(),
        contact: String(row[3] ?? '').trim(),
      })
    }
  }

  if (suppliersSheet) {
    const rows = XLSX.utils.sheet_to_json(suppliersSheet, { header: 1, defval: '' })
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

function parseRules(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  const rules = []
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

function parseExceptions(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  const exceptions = []
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || !row[0]) continue
    const condition = String(row[0] ?? '').trim()
    const action = String(row[1] ?? '').trim()
    const explanation = String(row[2] ?? '').trim()
    if (!condition) continue
    const type = detectExceptionType(action)
    if (!type) continue
    const match = condition.match(/поставщик\s+(\w+)/i)
    exceptions.push({
      type, condition, action, explanation,
      supplierCode: match?.[1],
    })
  }
  return exceptions
}

function detectExceptionType(action) {
  const a = action.toLowerCase()
  if (a.includes('исключ') || a.includes('exclude') || a.includes('удали')) return 'exclude_supplier'
  if (a.includes('предупр') || a.includes('warning') || a.includes('показать')) return 'warning'
  if (a.includes('письм') || a.includes('insert') || a.includes('добавить')) return 'email_insert'
  return null
}

function toNum(val) {
  if (typeof val === 'number') return val
  return parseInt(String(val)) || 0
}

function toFloat(val) {
  if (typeof val === 'number') return val
  return parseFloat(String(val).replace(',', '.')) || 0
}
