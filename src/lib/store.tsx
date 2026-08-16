import { createContext, useContext, useState, type ReactNode } from 'react'
import type { RFQParams, RuleMatrix, Supplier, LogEntry, SendMode } from './types'
import { matchSuppliers, ALL_SUPPLIERS, type MatchResultExtended } from './supplierMatcher'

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
  const [matrix, setMatrixState] = useState<RuleMatrix | null>(null)
  const [matrixFileName, setMatrixFileName] = useState('')
  const [matrixStats, setMatrixStats] = useState('')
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
    : ALL_SUPPLIERS

  const setParams = (p: RFQParams | null) => {
    setParamsState(p)
    setEmailSubject(p ? `RFQ: ${p.fileName}` : '')
    setManualCodes([])
    if (p) {
      const mr = matchSuppliers(p)
      setMatchResultExt(mr)
      setSelectedCodes(mr.suppliers.map((s) => s.code))
    } else {
      setMatchResultExt({ suppliers: [], warnings: [], emailInserts: [] })
      setSelectedCodes([])
    }
  }

  const setMatrix = (m: RuleMatrix | null) => {
    setMatrixState(m)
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