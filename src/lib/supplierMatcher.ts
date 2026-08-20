import type { RFQParams, Supplier, RuleMatrix, SupplierRule, Exception } from './types'
import defaultMatrix from '../data/defaultMatrix.json'

export interface MatchResultExtended {
  suppliers: { code: string; priority: number; checked: boolean; isManual: boolean }[]
  warnings: string[]
  emailInserts: string[]
}

/** Встроенная матрица по умолчанию (из Excel) */
export const DEFAULT_MATRIX: RuleMatrix = defaultMatrix as RuleMatrix

export const ALL_SUPPLIER_CODES = DEFAULT_MATRIX.suppliers.map((s) => s.code)

export const CONTACTS: Record<string, { email: string; cc: string }> = Object.fromEntries(
  DEFAULT_MATRIX.suppliers.map((s) => [s.code, { email: s.email, cc: s.cc }]),
)

export const ALL_SUPPLIERS: Supplier[] = DEFAULT_MATRIX.suppliers

/**
 * Подбор поставщиков на основе параметров RFQ и матрицы правил.
 */
export function matchSuppliers(params: RFQParams, matrix?: RuleMatrix | null): MatchResultExtended {
  const src = matrix ?? DEFAULT_MATRIX
  const mat = params.material === 'алюминий' ? 'AL' : params.material
  const layersVal = params.layers
  const thick = params.thickness
  const areaVal = params.area
  const xout = params.xOut ? 'YES' : 'NO'
  const isIpcClass3 = Boolean(params.isIpcClass3)
  const isSolderMask01 = Boolean(params.isSolderMask01)
  const isComplex = isIpcClass3 || isSolderMask01 || Boolean(params.isComplex)

  const complexity = isIpcClass3 && isSolderMask01
    ? 'Да (IPC3 + Solder mask)'
    : isIpcClass3
      ? 'Да (IPC3)'
      : isSolderMask01
        ? 'Да (Solder mask 0.1)'
        : 'Нет'

  const matchedRules = src.rules.filter((r) => ruleMatches(r, mat, layersVal, thick, xout, areaVal, isComplex, complexity))

  const supplierMap = new Map<string, number>()
  matchedRules.forEach((rule) => {
    rule.supplierCodes.forEach((code, idx) => {
      const priority = idx + 1
      if (!supplierMap.has(code) || priority < supplierMap.get(code)!) {
        supplierMap.set(code, priority)
      }
    })
  })

  if (supplierMap.size === 0) {
    const fallback = ['FCW', 'ZXH', 'GIT']
    fallback.forEach((name, idx) => supplierMap.set(name, idx + 1))
  }

  const suppliers = [...supplierMap.entries()]
    .map(([code, priority]) => ({ code, priority, checked: true, isManual: false }))
    .sort((a, b) => a.priority - b.priority)

  const warnings = buildWarnings(params, mat, layersVal, isComplex, thick, xout, src.exceptions, isIpcClass3, isSolderMask01)
  const emailInserts = buildEmailInserts(params, suppliers, src.exceptions)

  return { suppliers, warnings, emailInserts }
}

function ruleMatches(
  rule: SupplierRule,
  material: string,
  layers: number,
  thickness: number,
  xout: string,
  area: number,
  isComplex: boolean,
  complexity: string,
): boolean {
  if (rule.material !== material) return false
  if (layers < rule.minLayers || layers > rule.maxLayers) return false
  if (thickness < rule.thicknessMin - 0.01 || thickness > rule.thicknessMax + 0.01) return false
  if (rule.xout !== xout) return false
  if (area < rule.minArea - 0.01) return false

  if (rule.complexity === 'Нет' && isComplex) return false
  if (rule.complexity !== 'Нет' && !isComplex) return false

  // Для сложных плат: IPC3 правило подходит для IPC3+Solder mask и наоборот
  if (isComplex && rule.complexity !== 'Нет') {
    const ruleIsIpc = rule.complexity.includes('IPC3')
    const ruleIsMask = rule.complexity.includes('Solder mask')
    const paramIsIpc = complexity.includes('IPC3')
    const paramIsMask = complexity.includes('Solder mask')
    if (ruleIsIpc && !paramIsIpc) return false
    if (ruleIsMask && !paramIsMask && rule.complexity.includes('Solder mask 0.1')) return false
  }

  return true
}

function buildWarnings(
  params: RFQParams,
  mat: string,
  layersVal: number,
  isComplex: boolean,
  thick: number,
  xout: string,
  exceptions: Exception[],
  isIpcClass3: boolean,
  isSolderMask01: boolean,
): string[] {
  const warnings: string[] = []

  for (const exc of exceptions) {
    if (exc.type !== 'warning') continue
    if (matchesExceptionCondition(exc, params)) {
      warnings.push(`ℹ️ ${exc.explanation || exc.condition}`)
    }
  }

  if (mat === 'AL' && layersVal === 1) {
    warnings.push('ℹ️ Алюминиевая плата, 1 слой. Рекомендуем XJY (добавьте +5 дней к сроку).')
  }
  if (isIpcClass3) {
    warnings.push('ℹ️ IPC Class 3. Добавлены высокотехнологичные заводы.')
  }
  if (isSolderMask01) {
    warnings.push('ℹ️ Min solder mask 0.1. Учтена узкая маска.')
  }
  if (Math.abs(thick - 1.5) < 0.1) {
    warnings.push('ℹ️ Толщина 1.5 мм — ZXH исключён (они делают 1.6 мм).')
  }
  if (xout === 'YES') {
    warnings.push('ℹ️ X-Out YES: цена обычно ниже, но возможен брак.')
  }

  return warnings
}

function buildEmailInserts(
  params: RFQParams,
  suppliers: { code: string }[],
  exceptions: Exception[],
): string[] {
  const inserts: string[] = []

  for (const exc of exceptions) {
    if (exc.type !== 'email_insert') continue
    if (matchesExceptionCondition(exc, params)) {
      inserts.push(exc.explanation || exc.condition)
    }
  }

  if (suppliers.some((s) => s.code === 'XJY')) {
    const xjyExc = exceptions.find(
      (e) => e.type === 'warning' && e.supplierCode === 'XJY',
    )
    if (xjyExc && !inserts.some((s) => s.includes('XJY'))) {
      // XJY warning handled separately in UI
    }
  }

  return inserts
}

function matchesExceptionCondition(exc: Exception, params: RFQParams): boolean {
  const cond = exc.condition.toLowerCase()

  if (cond.includes('повторн') && params.orderType === 'repeat') return true
  if (cond.includes('нов') && params.orderType === 'new') return true

  if (exc.supplierCode) {
    // Проверяется отдельно в UI при выборе поставщика
    return false
  }

  return false
}

/** Получить контакт поставщика из матрицы или fallback */
export function getSupplierContact(
  code: string,
  matrix?: RuleMatrix | null,
): { email: string; cc: string; contact: string } {
  const src = matrix ?? DEFAULT_MATRIX
  const supplier = src.suppliers.find((s) => s.code === code)
  return {
    email: supplier?.email ?? '',
    cc: supplier?.cc ?? '',
    contact: supplier?.contact ?? '',
  }
}
