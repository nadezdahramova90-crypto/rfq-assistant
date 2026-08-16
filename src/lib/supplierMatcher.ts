import type { RFQParams, Supplier } from './types'

export interface MatchResult {
  suppliers: Supplier[]
  warnings: string[]
  emailInserts: string[]
}

/* ======== Встроенные данные из прототипа (16 правил, 11 поставщиков) ======== */

export const ALL_SUPPLIER_CODES = ['FCW', 'ZXH', 'GIT', 'IQP', 'YXD', 'XJY', 'BEN', 'DJA', 'JRE', 'CHY', 'Santak']

export const CONTACTS: Record<string, { email: string; cc: string }> = {
  FCW: { email: 'procurement@fcw.com', cc: 'manager@fcw.com' },
  ZXH: { email: 'sales@zxh.com', cc: '' },
  GIT: { email: 'rfq@git.com', cc: '' },
  IQP: { email: 'info@iqp.com', cc: 'purchasing@iqp.com' },
  YXD: { email: 'yxd@yxd.com', cc: '' },
  XJY: { email: 'xjy@xjy.com', cc: '' },
  BEN: { email: 'ben@ben.com', cc: '' },
  DJA: { email: 'dja@dja.com', cc: '' },
  JRE: { email: 'jre@jre.com', cc: '' },
  CHY: { email: 'chy@chy.com', cc: '' },
  Santak: { email: 'santak@santak.com', cc: '' },
}

export const ALL_SUPPLIERS: Supplier[] = ALL_SUPPLIER_CODES.map((code) => ({
  code,
  name: code === 'Santak' ? 'Santak' : code,
  email: CONTACTS[code]?.email ?? '',
  cc: CONTACTS[code]?.cc ?? '',
  contact: '',
}))

/** Одно правило из прототипа */
interface RuleDef {
  material: string
  layersMin: number
  layersMax: number
  complexity: string        // 'Нет' | 'Да (IPC3)' | 'Да (Solder mask 0.1)' | 'Да (IPC3 + Solder mask)'
  thicknessMin: number
  thicknessMax: number
  xout: string              // 'NO' | 'YES'
  areaMin: number
  prio1: string
  prio2: string
  prio3: string
}

/** 16 правил из HTML-прототипа */
const RULES: RuleDef[] = [
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Нет', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'NO',  areaMin: 0, prio1: 'FCW', prio2: 'ZXH', prio3: 'GIT' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Нет', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'YES', areaMin: 0, prio1: 'FCW', prio2: 'ZXH', prio3: 'GIT' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (IPC3)', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'NO',  areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (IPC3)', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'YES', areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (Solder mask 0.1)', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'NO',  areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (Solder mask 0.1)', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'YES', areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Нет', thicknessMin: 1.5, thicknessMax: 1.5, xout: 'NO',  areaMin: 0, prio1: 'FCW', prio2: 'GIT',  prio3: '' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Нет', thicknessMin: 1.5, thicknessMax: 1.5, xout: 'YES', areaMin: 0, prio1: 'FCW', prio2: 'GIT',  prio3: '' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (IPC3)', thicknessMin: 1.5, thicknessMax: 1.5, xout: 'NO',  areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Да (IPC3)', thicknessMin: 1.5, thicknessMax: 1.5, xout: 'YES', areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'FR4', layersMin: 2, layersMax: 6, complexity: 'Нет', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'NO',  areaMin: 3, prio1: 'FCW', prio2: 'ZXH', prio3: 'GIT' },
  { material: 'FR4', layersMin: 7, layersMax: 12, complexity: 'Нет', thicknessMin: 1.2, thicknessMax: 2.0, xout: 'NO',  areaMin: 0, prio1: 'GIT', prio2: 'IQP', prio3: 'YXD' },
  { material: 'AL', layersMin: 1, layersMax: 1, complexity: 'Нет', thicknessMin: 0, thicknessMax: 10, xout: 'NO',  areaMin: 0, prio1: 'XJY', prio2: 'BEN', prio3: 'DJA' },
  { material: 'AL', layersMin: 1, layersMax: 1, complexity: 'Нет', thicknessMin: 0, thicknessMax: 10, xout: 'YES', areaMin: 0, prio1: 'XJY', prio2: 'BEN', prio3: 'DJA' },
  { material: 'FR4', layersMin: 1, layersMax: 1, complexity: 'Нет', thicknessMin: 0, thicknessMax: 10, xout: 'NO',  areaMin: 0, prio1: 'BEN', prio2: 'DJA',  prio3: '' },
  { material: 'FR4', layersMin: 1, layersMax: 1, complexity: 'Нет', thicknessMin: 0, thicknessMax: 10, xout: 'YES', areaMin: 0, prio1: 'BEN', prio2: 'DJA',  prio3: '' },
]

export interface MatchResultExtended {
  suppliers: { code: string; priority: number; checked: boolean; isManual: boolean }[]
  warnings: string[]
  emailInserts: string[]
}

/**
 * Подбор поставщиков — точная копия логики из HTML-прототипа.
 * Возвращает массив с приоритетами + warnings + emailInserts.
 */
export function matchSuppliers(params: RFQParams): MatchResultExtended {
  const mat = params.material === 'алюминий' ? 'AL' : params.material
  const layersVal = params.layers
  const thick = params.thickness
  const areaVal = params.area
  const xout = params.xOut ? 'YES' : 'NO'
  const isComplex = params.isComplex

  // Определяем сложность
  let complexity: string
  if (isComplex) {
    complexity = 'Да (IPC3 + Solder mask)'
  } else {
    complexity = 'Нет'
  }

  // Ищем подходящие правила
  const matchedRules = RULES.filter((r) => {
    if (r.material !== mat) return false
    if (layersVal < r.layersMin || layersVal > r.layersMax) return false
    if (thick < r.thicknessMin - 0.01 || thick > r.thicknessMax + 0.01) return false
    if (r.xout !== xout) return false
    if (areaVal < r.areaMin - 0.01) return false
    // Сложность
    if (r.complexity === 'Нет' && isComplex) return false
    if (r.complexity !== 'Нет' && !isComplex) return false
    return true
  })

  // Собираем поставщиков с приоритетами
  const supplierMap = new Map<string, number>()
  matchedRules.forEach((rule) => {
    const prios = [rule.prio1, rule.prio2, rule.prio3].filter((p) => p && p !== '')
    prios.forEach((name, idx) => {
      const priority = idx + 1
      if (!supplierMap.has(name) || priority < supplierMap.get(name)!) {
        supplierMap.set(name, priority)
      }
    })
  })

  // Fallback — если ничего не подошло
  if (supplierMap.size === 0) {
    const fallback = ['FCW', 'ZXH', 'GIT']
    fallback.forEach((name, idx) => supplierMap.set(name, idx + 1))
  }

  const suppliers = [...supplierMap.entries()]
    .map(([code, priority]) => ({
      code,
      priority,
      checked: true,
      isManual: false,
    }))
    .sort((a, b) => a.priority - b.priority)

  // Предупреждения
  const warnings: string[] = []
  if (mat === 'AL' && layersVal === 1) {
    warnings.push('ℹ️ Алюминиевая плата, 1 слой. Рекомендуем XJY (добавьте +5 дней к сроку).')
  }
  if (isComplex) {
    warnings.push('ℹ️ Сложная плата (IPC Class 3). Добавлены высокотехнологичные заводы.')
  }
  if (thick === 1.5 || Math.abs(thick - 1.5) < 0.1) {
    warnings.push('ℹ️ Толщина 1.5 мм — ZXH исключён (они делают 1.6 мм).')
  }
  if (xout === 'YES') {
    warnings.push('ℹ️ X-Out YES: цена обычно ниже, но возможен брак.')
  }
  if (params.orderType === 'repeat') {
    warnings.push('ℹ️ Повторный заказ. Проверьте ERP и сравните цену с предыдущим.')
  }

  // Email inserts
  const emailInserts: string[] = []
  if (params.orderType === 'new') {
    emailInserts.push('Для нового заказа закладываем +3 дня на подготовку.')
  }
  if (suppliers.some((s) => s.code === 'XJY')) {
    emailInserts.push('Для XJY просим учесть +5 дней на согласование.')
  }

  return { suppliers, warnings, emailInserts }
}