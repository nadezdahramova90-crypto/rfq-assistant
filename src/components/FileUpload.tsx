import { useRef, useState } from 'react'
import { useApp } from '../lib/store'
import { parseRFQFile } from '../lib/rfqParser'
import { parseMatrixFile } from '../lib/matrixParser'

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
      const result = await parseMatrixFile(rulesFileSelected)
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

      {/* Подсказка — матрица уже загружена по умолчанию, можно заменить */}
      {!rfqFileSelected && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-800">
          ℹ️ Матрица правил загружена из встроенного файла. При необходимости вы можете загрузить
          обновлённую версию на шаге 1.
        </div>
      )}
    </div>
  )
}