import { createContext, useContext, useState, type ReactNode } from 'react'
import type { RFQParams, RuleMatrix, Supplier, LogEntry, SendMode } from './types'
import { matchSuppliers, DEFAULT_MATRIX, type MatchResultExtended } from './supplierMatcher'
import { buildDefaultEmailBody } from './emailTemplate'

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

  isProcessing: boolean
  setIsProcessing: (v: boolean) => void
  resetRfq: () => void
  rfqFileName: string
  setRfqFileName: (n: string) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [matrix, setMatrixState] = useState<RuleMatrix | null>(DEFAULT_MATRIX)
  const [matrixFileName, setMatrixFileName] = useState('Матрица поставщиков и правила выбора.xlsx (встроенная)')
  const [matrixStats, setMatrixStats] = useState(
    `✅ Правила загружены. Найдено ${DEFAULT_MATRIX.rules.length} правил, ${DEFAULT_MATRIX.suppliers.length} поставщиков, ${DEFAULT_MATRIX.exceptions.length} исключений.`,
  )
  const [matrixError, setMatrixError] = useState('')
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
  const [isProcessing, setIsProcessing] = useState(false)

  const allSuppliers: Supplier[] = matrix?.suppliers?.length
    ? matrix.suppliers
    : DEFAULT_MATRIX.suppliers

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
    // Пересчитать подбор, если уже есть параметры RFQ
    if (params && m) {
      const mr = matchSuppliers(params, m)
      setMatchResultExt(mr)
      setSelectedCodes(mr.suppliers.map((s) => s.code))
    }
  }

  const addLog = (entry: LogEntry) => {
    setLog((prev) => [entry, ...prev])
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
  const { matrix, params } = useApp()
  const src = matrix ? matrix : null
  if (params) return { color: '🟢', text: `Правила загружены, контакты: ${src?.suppliers?.length ?? 11} поставщиков` }
  if (src) return { color: '🟢', text: `Правила загружены, контакты: ${src.suppliers.length} поставщиков` }
  return { color: '🟡', text: 'Правила не загружены' }
}