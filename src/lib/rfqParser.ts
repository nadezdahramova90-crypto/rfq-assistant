import * as XLSX from 'xlsx'
import type { RFQParams } from './types'

/**
 * Парсит загруженный .xlsx-файл RFQ и извлекает ключевые параметры.
 * Поиск ведётся по ключевым словам в ячейках (регистронезависимо).
 */
export function parseRFQFile(file: File): Promise<RFQParams> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer)
        const workbook = XLSX.read(data, { type: 'array' })

        // Берём первый лист
        const sheetName = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheetName]

        // Преобразуем в массив массивов для удобного поиска
        const rows: (string | number | undefined)[][] = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          defval: '',
        })

        const params = extractParams(rows, file.name)
        resolve(params)
      } catch (err) {
        reject(new Error(`Ошибка парсинга файла: ${(err as Error).message}`))
      }
    }

    reader.onerror = () => reject(new Error('Ошибка чтения файла'))
    reader.readAsArrayBuffer(file)
  })
}

/**
 * Основная логика извлечения параметров из массива строк Excel.
 */
function extractParams(rows: (string | number | undefined)[][], fileName: string): RFQParams {
  // Значения по умолчанию
  let material = 'FR4'
  let layers = 2
  let thickness = 1.6
  let isComplex = false
  let area = 0
  let xOut = false
  let orderType: 'new' | 'repeat' = 'new'
  let orderNumber = ''
  const notesParts: string[] = []

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    const rowText = row
      .filter((c) => c !== undefined && c !== '')
      .map((c) => String(c).trim())
      .join(' ')

    // Пропускаем пустые строки
    if (!rowText) continue

    const cells = row.map((c) => String(c ?? '').trim())

    // --- Тип заказа / номер заказа ---
    for (const cell of cells) {
      const lower = cell.toLowerCase()
      if (/заказ\s*(№|номер|number)/i.test(cell) || /order\s*(№|#|number)/i.test(cell)) {
        // Ищем номер в этой же ячейке или соседней
        const numMatch = cell.match(/[A-Za-z0-9\-_/]{3,}/)
        if (numMatch) orderNumber = numMatch[0]
      }
      if (/\bnew\b/i.test(cell) && !/review/i.test(cell)) {
        orderType = 'new'
      }
      if (/\brepeat\b/i.test(cell) || /повтор/i.test(cell) || /re-order/i.test(cell)) {
        orderType = 'repeat'
      }
    }

    // --- Материал ---
    const materialKeywords = ['fr4', 'fr-4', 'fr_4', 'aluminium', 'алюминий', 'aluminum', '铝']
    for (const cell of cells) {
      const lower = cell.toLowerCase()
      if (materialKeywords.some((kw) => lower.includes(kw))) {
        if (lower.includes('aluminium') || lower.includes('алюминий') || lower.includes('aluminum')) {
          material = 'алюминий'
        } else if (lower.includes('fr4') || lower.includes('fr-4') || lower.includes('fr_4')) {
          material = 'FR4'
        }
        // берём значение из соседней ячейки для более точного материала
        const idx = cells.indexOf(cell)
        if (idx + 1 < cells.length && cells[idx + 1]) {
          // соседняя ячейка может уточнять
        }
      }
    }

    // --- Слои ---
    const layerKeywords = ['layers', 'layer', 'слоёв', 'слоев', 'слоя', 'слой']
    for (let c = 0; c < cells.length; c++) {
      const lower = cells[c].toLowerCase()
      if (layerKeywords.some((kw) => lower.includes(kw))) {
        // ищем число в текущей или следующей ячейке
        const num = extractNumber(cells[c]) || (c + 1 < cells.length ? extractNumber(cells[c + 1]) : 0)
        if (num && num >= 1 && num <= 64) {
          layers = num
        }
      }
    }

    // --- Толщина (Board thickness) ---
    const thicknessKeywords = ['board thickness', 'thickness', 'толщина', 'толщин']
    for (let c = 0; c < cells.length; c++) {
      const lower = cells[c].toLowerCase()
      if (thicknessKeywords.some((kw) => lower.includes(kw))) {
        const num = extractNumber(cells[c]) || (c + 1 < cells.length ? extractNumber(cells[c + 1]) : 0)
        if (num && num > 0 && num < 10) {
          thickness = num
        }
      }
    }

    // --- Площадь (Total area) ---
    const areaKeywords = ['total area', 'area', 'площадь', 'sqm', 'm²', 'm2', 'кв.м', 'кв. м']
    for (let c = 0; c < cells.length; c++) {
      const lower = cells[c].toLowerCase()
      if (areaKeywords.some((kw) => lower.includes(kw))) {
        const num = extractNumber(cells[c]) || (c + 1 < cells.length ? extractNumber(cells[c + 1]) : 0)
        if (num && num > 0 && num < 100) {
          area = Math.round(num * 100) / 100
        }
      }
    }

    // --- X-Out ---
    const xoutKeywords = ['x-out', 'xout', 'x out', 'x. out']
    for (const cell of cells) {
      const lower = cell.toLowerCase()
      if (xoutKeywords.some((kw) => lower.includes(kw))) {
        if (lower.includes('yes') || lower.includes('y') || lower.includes('да') || lower.includes('1') || lower.includes('true')) {
          xOut = true
        } else if (lower.includes('no') || lower.includes('n') || lower.includes('нет') || lower.includes('0') || lower.includes('false')) {
          xOut = false
        }
      }
    }

    // --- Сложность (Notes) ---
    const notesKeywords = ['notes', 'note', 'примечание', 'remark', 'comment']
    for (const cell of cells) {
      const lower = cell.toLowerCase()
      if (notesKeywords.some((kw) => lower.includes(kw))) {
        // Это строка с заголовком Notes — собираем следующие строки или значение
        const cellIdx = cells.indexOf(cell)
        if (cellIdx + 1 < cells.length && cells[cellIdx + 1]) {
          notesParts.push(cells[cellIdx + 1])
        }
        // Также ищем ключевые слова в самой ячейке
        if (lower.includes('ipc class 3') || lower.includes('ipc3') || lower.includes('min solder mask') || lower.includes('узкая маска') || lower.includes('solder mask 0.1')) {
          isComplex = true
        }
      }
    }

    // --- Сложность: сканируем все ячейки на ключевые фразы ---
    for (const cell of cells) {
      const lower = cell.toLowerCase()
      if (
        lower.includes('ipc class 3') ||
        lower.includes('ipc3') ||
        lower.includes('class 3') ||
        lower.includes('min solder mask') ||
        lower.includes('solder mask 0.1') ||
        lower.includes('узкая маска') ||
        lower.includes('class iii')
      ) {
        isComplex = true
      }
    }
  }

  // Если Notes не были найдены, собираем всё как raw
  const notesRaw = notesParts.join('; ') || rows.map((r) => r.join(' ')).join('\n').slice(0, 500)

  return {
    fileName,
    orderType,
    material,
    layers,
    thickness,
    isComplex,
    area,
    xOut,
    notesRaw,
    orderNumber,
  }
}

/** Извлекает число из строки (первое встреченное) */
function extractNumber(text: string): number | null {
  const match = text.match(/(\d+[.,]?\d*)/)
  if (match) {
    const num = parseFloat(match[1].replace(',', '.'))
    return isNaN(num) ? null : num
  }
  return null
}