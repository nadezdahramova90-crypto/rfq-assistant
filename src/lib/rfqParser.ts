import * as XLSX from 'xlsx'
import type { RFQParams } from './types'

/**
 * Парсит загруженный .xlsx-файл RFQ и извлекает ключевые параметры.
 * Поддерживает формат листа «RFQ» (метка в колонке A, значение в C)
 * и резервный поиск по ключевым словам по всем ячейкам.
 */
export function parseRFQFile(file: File): Promise<RFQParams> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer)
        const workbook = XLSX.read(data, { type: 'array' })
        const params = parseRFQWorkbook(workbook, file.name)
        resolve(params)
      } catch (err) {
        reject(new Error(`Ошибка парсинга файла: ${(err as Error).message}`))
      }
    }

    reader.onerror = () => reject(new Error('Ошибка чтения файла'))
    reader.readAsArrayBuffer(file)
  })
}

/** Парсинг из workbook (для тестов и Node.js) */
export function parseRFQWorkbook(workbook: XLSX.WorkBook, fileName: string): RFQParams {
  const sheet = findRfqSheet(workbook)
  if (!sheet) {
    throw new Error('Не найден лист RFQ. Проверьте структуру файла.')
  }

  const rows: (string | number | undefined)[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
  })

  const fields = buildFieldMap(rows)
  return extractParamsFromFields(fields, rows, fileName)
}

function findRfqSheet(workbook: XLSX.WorkBook): XLSX.WorkSheet | null {
  const idx = workbook.SheetNames.findIndex((n) => n.trim().toLowerCase() === 'rfq')
  if (idx !== -1) return workbook.Sheets[workbook.SheetNames[idx]]
  return workbook.Sheets[workbook.SheetNames[0]] ?? null
}

/** Карта «нормализованная метка → значение» из колонок A/B и C */
function buildFieldMap(rows: (string | number | undefined)[][]): Map<string, string> {
  const map = new Map<string, string>()

  for (const row of rows) {
    const label = normalizeLabel(String(row[0] ?? ''))
    if (!label) continue

    const valueFromC = stringifyCell(row[2])
    const valueFromB = stringifyCell(row[1])

    // Значение чаще в колонке C; для первой строки (номер RFQ) — в B
    const value = valueFromC || (label.includes('rfq') ? valueFromB : '')
    if (value) {
      map.set(label, value)
    }
  }

  return map
}

function normalizeLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/:$/, '')
}

function stringifyCell(cell: string | number | undefined): string {
  if (cell === undefined || cell === null || cell === '') return ''
  return String(cell).trim()
}

function getField(map: Map<string, string>, ...aliases: string[]): string {
  for (const alias of aliases) {
    const key = normalizeLabel(alias)
    if (map.has(key)) return map.get(key)!
  }
  // Частичное совпадение
  for (const alias of aliases) {
    const needle = normalizeLabel(alias)
    for (const [k, v] of map) {
      if (k.includes(needle) || needle.includes(k)) return v
    }
  }
  return ''
}

function extractParamsFromFields(
  fields: Map<string, string>,
  rows: (string | number | undefined)[][],
  fileName: string,
): RFQParams {
  const rfqNumber = getField(fields, 'RFQ for Supplier #', 'RFQ for Supplier')
  const repeated = getField(fields, 'Repeated', 'Repeated:').toLowerCase()
  const pcbMaterial = getField(fields, 'PCB material')
  const layersRaw = getField(fields, 'Qty of layers', "Q'ty of layers")
  const thicknessRaw = getField(fields, 'Finished PCB thickness (mm)', 'Finished PCB thickness')
  const totalAreaSqM = getField(fields, 'Total area (sq. m)', 'Total area sq. m')
  const pcbAreaSqM = getField(fields, 'PCB area (sq. m)')
  const xOutRaw = getField(fields, 'X-Out', 'X Out')
  const note = getField(fields, 'Note')
  const fileLabel = getField(fields, 'File name')

  const orderType = parseOrderType(repeated)
  const previousOrderNumber = isPreviousOrderRef(repeated) ? repeated.trim() : ''

  const layers = parseInt(layersRaw) || fallbackScanNumber(rows, ['qty of layers', 'layers', 'сло']) || 2
  const thickness =
    parseFloat(thicknessRaw.replace(',', '.')) ||
    fallbackScanNumber(rows, ['finished pcb thickness', 'board thickness', 'толщин']) ||
    1.6

  let area =
    parseFloat(totalAreaSqM.replace(',', '.')) ||
    parseFloat(pcbAreaSqM.replace(',', '.')) ||
    fallbackScanNumber(rows, ['total area (sq. m)', 'total area', 'площад']) ||
    0

  area = Math.round(area * 10000) / 10000

  const xOut = parseXOut(xOutRaw) ?? fallbackScanXOut(rows)

  const notesParts = [
    rfqNumber ? `RFQ: ${rfqNumber}` : '',
    previousOrderNumber ? `Повтор заказа: ${previousOrderNumber}` : '',
    note,
    fileLabel,
  ].filter(Boolean)
  const notesRaw = notesParts.join('; ') || collectNotesFromRows(rows)
  const isIpcClass3 = detectIpcClass3(notesRaw, rows)
  const isSolderMask01 = detectSolderMask01(notesRaw, rows)

  return {
    fileName,
    orderType,
    material: normalizeMaterial(pcbMaterial, rows),
    layers: clampLayers(layers),
    thickness,
    isIpcClass3,
    isSolderMask01,
    isComplex: isIpcClass3 || isSolderMask01,
    area,
    xOut,
    notesRaw,
    orderNumber:
      orderType === 'repeat' && previousOrderNumber
        ? previousOrderNumber
        : rfqNumber || extractOrderFromFileName(fileName),
  }
}

/** Повторный заказ: в поле Repeated указан номер предыдущего заказа (PE...) */
function isPreviousOrderRef(value: string): boolean {
  return /^PE\d[\w-]*/i.test(value.trim())
}

function parseOrderType(repeated: string): 'new' | 'repeat' {
  const s = repeated.trim()
  if (!s) return 'new'
  if (/^new$/i.test(s) || /^no$/i.test(s)) return 'new'
  if (isPreviousOrderRef(s)) return 'repeat'
  if (/repeat|повтор|re-order|yes|да/i.test(s)) return 'repeat'
  return 'new'
}

function normalizeMaterial(raw: string, rows: (string | number | undefined)[][]): string {
  const s = raw.toLowerCase()
  if (s.includes('ro4003') || s.includes('rogers') || s.includes('ro4350')) return 'Rogers'
  if (/\bal\b/.test(s) || s.includes('alumin') || s.includes('алюмин')) return 'AL'
  if (s.includes('hitg') || s.includes('high tg') || s.includes('tg150')) return 'FR4 High TG'
  if (s.includes('fr-4') || s.includes('fr4') || s.includes('tg135') || s.includes('tg140')) {
    return 'FR4'
  }

  const fallback = fallbackScanText(rows, ['pcb material', 'material', 'материал'])
  if (fallback) return normalizeMaterial(fallback, [])

  return 'FR4'
}

function parseXOut(raw: string): boolean | null {
  const s = raw.toLowerCase().trim()
  if (!s) return null
  if (s === 'yes' || s === 'y' || s === 'да' || s === '1' || s === 'true') return true
  if (s === 'no' || s === 'n' || s === 'нет' || s === '0' || s === 'false') return false
  return null
}

function detectIpcClass3(notesRaw: string, rows: (string | number | undefined)[][]): boolean {
  const text = (notesRaw + '\n' + rows.flat().join(' ')).toLowerCase()
  return (
    text.includes('ipc class 3') ||
    text.includes('ipc3') ||
    text.includes('class 3') ||
    text.includes('class iii')
  )
}

function detectSolderMask01(notesRaw: string, rows: (string | number | undefined)[][]): boolean {
  const text = (notesRaw + '\n' + rows.flat().join(' ')).toLowerCase()
  return (
    text.includes('min solder mask') ||
    text.includes('solder mask 0.1') ||
    text.includes('узкая маска')
  )
}

function clampLayers(n: number): number {
  const allowed = [1, 2, 4, 6, 8, 10, 12]
  if (allowed.includes(n)) return n
  return allowed.reduce((prev, cur) =>
    Math.abs(cur - n) < Math.abs(prev - n) ? cur : prev,
  )
}

function extractOrderFromFileName(fileName: string): string {
  const base = fileName.replace(/\.xlsx?$/i, '')
  const match = base.match(/PE\d+[A-Z0-9-]+/i)
  return match?.[0] ?? base
}

function fallbackScanNumber(
  rows: (string | number | undefined)[][],
  keywords: string[],
): number | null {
  for (const row of rows) {
    const label = normalizeLabel(String(row[0] ?? ''))
    if (!keywords.some((kw) => label.includes(kw))) continue
    const num = extractNumber(stringifyCell(row[2]) || stringifyCell(row[1]))
    if (num !== null) return num
  }
  return null
}

function fallbackScanText(
  rows: (string | number | undefined)[][],
  keywords: string[],
): string {
  for (const row of rows) {
    const label = normalizeLabel(String(row[0] ?? ''))
    if (!keywords.some((kw) => label.includes(kw))) continue
    const val = stringifyCell(row[2]) || stringifyCell(row[1])
    if (val) return val
  }
  return ''
}

function fallbackScanXOut(rows: (string | number | undefined)[][]): boolean {
  for (const row of rows) {
    const label = normalizeLabel(String(row[0] ?? ''))
    if (!label.includes('x-out') && !label.includes('x out')) continue
    return parseXOut(stringifyCell(row[2]) || stringifyCell(row[1])) ?? false
  }
  return false
}

function collectNotesFromRows(rows: (string | number | undefined)[][]): string {
  const parts: string[] = []
  for (const row of rows) {
    const label = normalizeLabel(String(row[0] ?? ''))
    if (label.includes('note') || label.includes('remark') || label.includes('comment')) {
      const val = stringifyCell(row[2]) || stringifyCell(row[1])
      if (val) parts.push(val)
    }
  }
  return parts.join('; ').slice(0, 500)
}

function extractNumber(text: string): number | null {
  const match = text.match(/(\d+[.,]?\d*)/)
  if (!match) return null
  const num = parseFloat(match[1].replace(',', '.'))
  return isNaN(num) ? null : num
}
