import { useRef, useState } from 'react'
import { useApp } from '../lib/store'
import { parseRFQFile } from '../lib/rfqParser'
import { apiJson } from '../lib/api'
import type { RuleMatrix } from '../lib/types'

type MatrixImportResponse = {
  matrix: RuleMatrix
  summary: { suppliers: number; rules: number; exceptions: number }
}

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
    matrixLoading,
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
  const [rulesUploading, setRulesUploading] = useState(false)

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
    setRulesUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', rulesFileSelected)
      const result = await apiJson<MatrixImportResponse>('/matrix/import', {
        method: 'POST',
        body: formData,
      })
      setMatrix(result.matrix)
      const s = result.summary
      setMatrixStats(
        `✅ Правила загружены. Найдено ${s.rules} правил, ${s.suppliers} поставщиков, ${s.exceptions} исключений.`,
      )
    } catch (err) {
      setMatrixError(`❌ Ошибка загрузки матрицы: ${(err as Error).message}`)
    } finally {
      setRulesUploading(false)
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
          Матрица хранится на сервере и общая для всех пользователей.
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
            disabled={!rulesFileSelected || rulesUploading}
            className="rounded-md bg-[#0f172a] px-5 py-2 text-sm text-white hover:bg-[#1e293b] transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {rulesUploading ? '⏳ Загрузка…' : 'Загрузить правила'}
          </button>
          {matrix && !matrixLoading && (
            <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
              ✅ Загружено
            </span>
          )}
        </div>

        {matrixLoading && (
          <p className="text-sm text-gray-500">⏳ Загрузка матрицы с сервера…</p>
        )}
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
            disabled={!matrix}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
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
            disabled={!rfqFileSelected || isProcessing || !matrix}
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

      {!matrix && !matrixLoading && matrixError && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          ⚠️ Матрица правил недоступна. Загрузите Excel-файл на шаге 1 или обратитесь к администратору.
        </div>
      )}
    </div>
  )
}
