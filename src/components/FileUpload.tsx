import { useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { useApp } from '../lib/store'
import { parseRFQFile } from '../lib/rfqParser'
import type { Supplier, SupplierRule, Exception, RuleMatrix } from '../lib/types'

/**
 * Шаг 1: загрузка матрицы правил
 * Шаг 2: загрузка RFQ-файла
 */
export default function FileUpload() {
  const {
    matrix,
    setMatrix,
    matrixFileName,
    setMatrixFileName,
    matrixStats,
    setMatrixStats,
    matrixError,
    setMatrixError,
    rfqFileName,
    setRfqFileName,
    params,
    setParams,
    isProcessing,
    setIsProcessing,
    addLog,
  } = useApp()

  const rulesInputRef = useRef<HTMLInputElement>(null)
  const rfqInputRef = useRef<HTMLInputElement>(null)

  const [rulesFileSelected, setRulesFileSelected] = useState<File | null>(null)
  const [rfqFileSelected, setRfqFileSelected] = useState<File | null>(null)
  const [rfqError, setRfqError] = useState('')

  /* ---- Шаг 1: Правила ---- */
  const handleRulesSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setRulesFileSelected(file)
      setMatrixFileName(file.name)
      setMatrixError('')
    }
  }

  const handleRulesUpload = async () => {
    if (!rulesFileSelected) return
    setMatrixError('')
    setMatrixStats('')
    try {
      const result = await parseRulesFile(rulesFileSelected)
      setMatrix(result)
      setMatrixStats(
        `✅ Правила загружены. Найдено ${result.rules.length} правил, ${result.suppliers.length} поставщиков, ${result.exceptions.length} исключений.`,
      )
      addLog({
        timestamp: new Date().toLocaleString('ru-RU'),
        fileName: rulesFileSelected.name,
        params: null as any,
        selectedSuppliers: [],
        emailBody: '',
        status: 'generated',
      })
    } catch (err) {
      setMatrixError(`❌ Ошибка: ${(err as Error).message}`)
    }
  }

  /* ---- Шаг 2: RFQ ---- */
  const handleRfqSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setRfqFileSelected(file)
      setRfqFileName(file.name)
      setRfqError('')
    }
  }

  const handleRfqProcess = async () => {
    if (!rfqFileSelected) return
    setRfqError('')
    setIsProcessing(true)
    try {
      const parsed = await parseRFQFile(rfqFileSelected)
      setParams(parsed)
      addLog({
        timestamp: new Date().toLocaleString('ru-RU'),
        fileName: rfqFileSelected.name,
        params: parsed,
        selectedSuppliers: [],
        emailBody: '',
        status: 'generated',
      })
    } catch (err) {
      setRfqError(`❌ Ошибка: ${(err as Error).message}`)
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* ===== Шаг 1 ===== */}
      <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
        <h2 className="text-base font-semibold text-[#0f172a]">
          Шаг 1. Загрузите правила выбора поставщиков
        </h2>
        <p className="text-xs text-gray-500">
          Загрузите Excel-файл с матрицей поставщиков, контактами и исключениями.
          Это нужно сделать один раз при первом использовании или при изменении правил.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => rulesInputRef.current?.click()}
            className="rounded-md border border-gray-300 bg-gray-50 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition"
          >
            📁 Выберите файл правил
          </button>
          <span className="text-sm text-gray-500">
            {matrixFileName || 'Файл не выбран'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRulesUpload}
            disabled={!rulesFileSelected}
            className="rounded-md bg-[#0f172a] px-5 py-2 text-sm text-white hover:bg-[#1e293b] transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Загрузить правила
          </button>
          {matrix && (
            <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
              ✅ Загружено
            </span>
          )}
        </div>

        {matrixStats && (
          <p className="text-sm text-green-700">{matrixStats}</p>
        )}
        {matrixError && (
          <p className="text-sm text-red-600">{matrixError}</p>
        )}

        <input
          ref={rulesInputRef}
          type="file"
          accept=".xlsx"
          onChange={handleRulesSelect}
          className="hidden"
        />
      </div>

      {/* ===== Шаг 2 ===== */}
      <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
        <h2 className="text-base font-semibold text-[#0f172a]">
          Шаг 2. Загрузите RFQ-файл
        </h2>
        <p className="text-xs text-gray-500">
          Выберите Excel-файл с параметрами платы от фермера или инженера.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => rfqInputRef.current?.click()}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 transition"
          >
            📁 Выберите RFQ-файл
          </button>
          <span className="text-sm text-gray-500">
            {rfqFileName || 'Файл не выбран'}
          </span>
          {rfqFileSelected && !params && (
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
              Файл выбран
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRfqProcess}
            disabled={!rfqFileSelected || isProcessing}
            className="rounded-md bg-blue-600 px-5 py-2 text-sm text-white hover:bg-blue-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isProcessing ? '⏳ Обработка файла...' : 'Обработать RFQ'}
          </button>
          {params && (
            <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
              ✅ Параметры извлечены
            </span>
          )}
        </div>

        {rfqError && <p className="text-sm text-red-600">{rfqError}</p>}

        <input
          ref={rfqInputRef}
          type="file"
          accept=".xlsx"
          onChange={handleRfqSelect}
          className="hidden"
        />
      </div>

      {/* Подсказка */}
      {!matrix && !rfqFileSelected && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          ⚠️ Рекомендуется сначала загрузить матрицу правил, иначе подбор поставщиков
          будет ограничен базовыми правилами.
        </div>
      )}
    </div>
  )
}

/**
 * Парсинг файла матрицы правил (4 листа)
 */
async function parseRulesFile(file: File): Promise<RuleMatrix> {
  const data = await file.arrayBuffer()
  const wb = XLSX.read(data, { type: 'array' })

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
    throw new Error('Отсутствует лист "Контакты поставщиков". Проверьте файл.')
  }

  // Парсим поставщиков
  const suppliers: Supplier[] = []
  const contactSheets = [contactsSheet, suppliersSheet].filter(Boolean)
  for (const sheet of contactSheets) {
    if (!sheet) continue
    const rows: (string | number)[][] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
    })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || row.length < 2) continue
      const code = String(row[0] ?? '').trim().toUpperCase()
      if (!code) continue
      if (suppliers.some((s) => s.code === code)) continue
      suppliers.push({
        code,
        name: String(row[1] ?? '').trim() || code,
        email: String(row[2] ?? '').trim(),
        cc: String(row[3] ?? '').trim(),
        contact: String(row[4] ?? '').trim(),
      })
    }
  }

  // Парсим правила
  const rules: SupplierRule[] = []
  if (rulesSheet) {
    const rows: (string | number)[][] = XLSX.utils.sheet_to_json(rulesSheet, {
      header: 1,
      defval: '',
    })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || row.length < 2) continue
      const rule = parseRuleRow(row)
      if (rule) rules.push(rule)
    }
  }

  // Парсим исключения
  const exceptions: Exception[] = []
  if (exceptionsSheet) {
    const rows: (string | number)[][] = XLSX.utils.sheet_to_json(exceptionsSheet, {
      header: 1,
      defval: '',
    })
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (!row || !row[0]) continue
      const exc = parseExceptionRow(row)
      if (exc) exceptions.push(exc)
    }
  }

  return { suppliers, rules, exceptions }
}

function parseRuleRow(row: (string | number)[]): SupplierRule | null {
  const cells = row.map((c) => String(c ?? '').trim())
  if (cells.length < 2) return null

  const material = cells[0] || '*'
  const minLayers = parseInt(cells[1]) || 0
  const maxLayers = parseInt(cells[2]) || 0
  const complexStr = (cells[3] || '').toLowerCase()
  const maxThickness = parseFloat(cells[4]) || 0
  const minArea = parseFloat(cells[5]) || 0

  let complexOnly: boolean | undefined
  if (complexStr.includes('сложн') || complexStr.includes('complex') || complexStr === 'да' || complexStr === 'yes') {
    complexOnly = true
  } else if (complexStr.includes('прост') || complexStr.includes('simple') || complexStr === 'нет' || complexStr === 'no') {
    complexOnly = false
  }

  const supplierCodes = (cells[cells.length - 1] || '')
    .split(/[,;/\n]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)

  if (supplierCodes.length === 0) return null

  return {
    material: material === '*' ? '*' : material,
    minLayers,
    maxLayers,
    complexOnly,
    maxThickness,
    minArea,
    supplierCodes,
  }
}

function parseExceptionRow(row: (string | number)[]): Exception | null {
  const cells = row.map((c) => String(c ?? '').trim())
  if (cells.length < 2) return null

  const typeStr = cells[0].toLowerCase()
  let type: Exception['type']

  if (typeStr.includes('исключ') || typeStr.includes('exclude') || typeStr.includes('удали') || typeStr.includes('искл')) {
    type = 'exclude_supplier'
  } else if (typeStr.includes('предупр') || typeStr.includes('warning') || typeStr.includes('вниман')) {
    type = 'warning'
  } else if (typeStr.includes('встав') || typeStr.includes('insert') || typeStr.includes('email') || typeStr.includes('письм')) {
    type = 'email_insert'
  } else {
    return null
  }

  return {
    type,
    supplierCode: cells[1]?.toUpperCase() || undefined,
    condition: cells[2] || undefined,
    action: cells[3] || cells[1] || '',
  }
}