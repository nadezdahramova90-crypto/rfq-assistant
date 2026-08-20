import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'
import type { RFQParams, RuleMatrix, Supplier, LogEntry, SendMode } from './types'
import { matchSuppliers, type MatchResultExtended } from './supplierMatcher'
import { buildDefaultEmailBody } from './emailTemplate'
import { apiJson } from './api'

type ApiLogRow = {
  timestamp: string
  fileName: string
  params: Partial<RFQParams>
  selectedSuppliers: string[]
  emailBody: string
  emailSubject?: string
  status: string
  errorMessage?: string
}

function mapApiLog(row: ApiLogRow): LogEntry {
  return {
    timestamp: row.timestamp,
    fileName: row.fileName,
    params: row.params as RFQParams,
    selectedSuppliers: row.selectedSuppliers ?? [],
    emailBody: row.emailBody ?? '',
    emailSubject: row.emailSubject,
    status: row.status as LogEntry['status'],
    errorMessage: row.errorMessage,
  }
}

function formatMatrixStats(matrix: RuleMatrix): string {
  return `✅ Правила загружены. Найдено ${matrix.rules.length} правил, ${matrix.suppliers.length} поставщиков, ${matrix.exceptions.length} исключений.`
}

/* ------------------------------------------------------- */
/* Тип контекста */
/* ------------------------------------------------------- */
interface AppState {
  matrix: RuleMatrix | null
  setMatrix: (m: RuleMatrix | null) => void
  matrixFileName: string
  setMatrixFileName: (n: string) => void
  matrixStats: string
  setMatrixStats: (s: string) => void
  matrixError: string
  setMatrixError: (s: string) => void
  matrixLoading: boolean

  params: RFQParams | null
  setParams: (p: RFQParams | null) => void

  /** Результат подбора поставщиков с приоритетами */
  matchResultExt: MatchResultExtended
  setMatchResultExt: (r: MatchResultExtended) => void

  /** Выбранные коды поставщиков */
  selectedCodes: string[]
  setSelectedCodes: (codes: string[]) => void

  /** Ручные добавления */
  manualCodes: string[]
  setManualCodes: (codes: string[]) => void

  allSuppliers: Supplier[]

  emailSubject: string
  setEmailSubject: (t: string) => void
  emailBody: string
  setEmailBody: (t: string) => void
  sendMode: SendMode
  setSendMode: (m: SendMode) => void

  log: LogEntry[]
  addLog: (entry: LogEntry) => void
  loadLogs: () => Promise<void>
  logsLoading: boolean
  logError: string

  isProcessing: boolean
  setIsProcessing: (v: boolean) => void
  resetRfq: () => void
  rfqFileName: string
  setRfqFileName: (n: string) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [matrix, setMatrixState] = useState<RuleMatrix | null>(null)
  const [matrixFileName, setMatrixFileName] = useState('')
  const [matrixStats, setMatrixStats] = useState('')
  const [matrixError, setMatrixError] = useState('')
  const [matrixLoading, setMatrixLoading] = useState(true)
  const [rfqFileName, setRfqFileName] = useState('')
  const [params, setParamsState] = useState<RFQParams | null>(null)
  const [matchResultExt, setMatchResultExt] = useState<MatchResultExtended>({
    suppliers: [],
    warnings: [],
    emailInserts: [],
  })
  const [selectedCodes, setSelectedCodes] = useState<string[]>([])
  const [manualCodes, setManualCodes] = useState<string[]>([])
  const [emailSubject, setEmailSubject] = useState('')
  const [emailBody, setEmailBody] = useState('')
  const [sendMode, setSendMode] = useState<SendMode>('generate')
  const [log, setLog] = useState<LogEntry[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logError, setLogError] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)

  const allSuppliers: Supplier[] = matrix?.suppliers ?? []

  useEffect(() => {
    let cancelled = false
    setMatrixLoading(true)
    setMatrixError('')
    apiJson<RuleMatrix>('/matrix')
      .then((m) => {
        if (cancelled) return
        setMatrixState(m)
        setMatrixFileName('Матрица из базы данных')
        setMatrixStats(formatMatrixStats(m))
      })
      .catch((err) => {
        if (cancelled) return
        setMatrixState(null)
        setMatrixStats('')
        const msg = err instanceof Error ? err.message : 'Неизвестная ошибка'
        setMatrixError(`❌ Не удалось загрузить матрицу: ${msg}`)
      })
      .finally(() => {
        if (!cancelled) setMatrixLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const setParams = (p: RFQParams | null) => {
    setParamsState(p)
    setEmailSubject(p ? `RFQ: ${p.fileName}` : '')
    setEmailBody(p ? buildDefaultEmailBody(p) : '')
    setManualCodes([])
    if (p) {
      const mr = matchSuppliers(p, matrix)
      setMatchResultExt(mr)
      setSelectedCodes(mr.suppliers.map((s) => s.code))
    } else {
      setMatchResultExt({ suppliers: [], warnings: [], emailInserts: [] })
      setSelectedCodes([])
    }
  }

  const setMatrix = (m: RuleMatrix | null) => {
    setMatrixState(m)
    if (params && m) {
      const mr = matchSuppliers(params, m)
      setMatchResultExt(mr)
      setSelectedCodes(mr.suppliers.map((s) => s.code))
    }
  }

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogError('')
    try {
      const data = await apiJson<{ logs: ApiLogRow[] }>('/rfq-logs')
      setLog(data.logs.map(mapApiLog))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Неизвестная ошибка'
      setLogError(`Не удалось загрузить лог: ${msg}`)
      console.warn('Не удалось загрузить логи RFQ:', err)
    } finally {
      setLogsLoading(false)
    }
  }, [])

  const addLog = (entry: LogEntry) => {
    setLog((prev) => [entry, ...prev])
    setLogError('')
    apiJson<{ id: string }>('/rfq-logs', {
      method: 'POST',
      body: JSON.stringify({
        fileName: entry.fileName,
        params: entry.params,
        selectedSuppliers: entry.selectedSuppliers,
        emailBody: entry.emailBody,
        emailSubject: entry.emailSubject ?? '',
        status: entry.status,
        errorMessage: entry.errorMessage,
      }),
    }).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Неизвестная ошибка'
      setLogError(`Не удалось сохранить запись лога: ${msg}`)
      console.warn('Не удалось сохранить запись лога:', err)
    })
  }

  const resetRfq = () => {
    setParamsState(null)
    setRfqFileName('')
    setEmailSubject('')
    setEmailBody('')
    setMatchResultExt({ suppliers: [], warnings: [], emailInserts: [] })
    setSelectedCodes([])
    setManualCodes([])
    setIsProcessing(false)
  }

  const value: AppState = {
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
    matchResultExt,
    setMatchResultExt,
    selectedCodes,
    setSelectedCodes,
    manualCodes,
    setManualCodes,
    allSuppliers,
    emailSubject,
    setEmailSubject,
    emailBody,
    setEmailBody,
    sendMode,
    setSendMode,
    log,
    addLog,
    loadLogs,
    logsLoading,
    logError,
    isProcessing,
    setIsProcessing,
    resetRfq,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppState {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp должен использоваться внутри AppProvider')
  return ctx
}

export function useSystemStatus(): { color: string; text: string } {
  const { matrix, params, matrixLoading, matrixError } = useApp()
  if (matrixLoading) return { color: '🟡', text: 'Загрузка матрицы…' }
  if (matrixError) return { color: '🔴', text: 'Матрица недоступна' }
  if (params && matrix) {
    return { color: '🟢', text: `Правила загружены, контакты: ${matrix.suppliers.length} поставщиков` }
  }
  if (matrix) {
    return { color: '🟢', text: `Правила загружены, контакты: ${matrix.suppliers.length} поставщиков` }
  }
  return { color: '🟡', text: 'Правила не загружены' }
}
