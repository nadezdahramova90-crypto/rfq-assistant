/* ============================================================
 * Типы данных для приложения "Автоматизация закупок печатных плат"
 * ============================================================ */

/** Параметры, извлечённые из RFQ + введённые пользователем */
export interface RFQParams {
  /** Имя загруженного файла */
  fileName: string
  /** Тип заказа: 'new', 'repeat' */
  orderType: 'new' | 'repeat'
  /** Материал: FR4, алюминий, ... */
  material: string
  /** Количество слоёв */
  layers: number
  /** Толщина платы в мм */
  thickness: number
  /** IPC Class 3 */
  isIpcClass3: boolean
  /** Min solder mask 0.1 */
  isSolderMask01: boolean
  /** Сложная плата (любой из флагов сложности) */
  isComplex: boolean
  /** Площадь в кв.м */
  area: number
  /** X-Out разрешён? */
  xOut: boolean
  /** Сырые примечания из RFQ (для отладки) */
  notesRaw: string
  /** Номер заказа (для повторных) */
  orderNumber: string
}

/** Один поставщик из матрицы */
export interface Supplier {
  /** Короткое имя (FCW, ZXH, …) */
  code: string
  /** Полное название завода */
  name: string
  /** Email основной */
  email: string
  /** Email для копии */
  cc: string
  /** Контактное лицо */
  contact: string
}

/** Одно правило из листа «Правила» */
export interface SupplierRule {
  /** ID правила из Excel */
  id?: number
  /** Материал (FR4 / AL / *) */
  material: string
  /** Минимальное количество слоёв */
  minLayers: number
  /** Максимальное количество слоёв */
  maxLayers: number
  /** Сложность: 'Нет' | 'Да (IPC3)' | 'Да (Solder mask 0.1)' | 'Да (IPC3 + Solder mask)' */
  complexity: string
  /** Минимальная толщина в мм */
  thicknessMin: number
  /** Максимальная толщина в мм */
  thicknessMax: number
  /** X-Out: 'NO' | 'YES' */
  xout: string
  /** Минимальная площадь в кв.м */
  minArea: number
  /** Коды поставщиков по приоритетам (1, 2, 3) */
  supplierCodes: string[]
}

/** Исключение (спецправило) из листа «Исключения» */
export interface Exception {
  /** Тип: 'exclude_supplier' | 'warning' | 'email_insert' */
  type: 'exclude_supplier' | 'warning' | 'email_insert'
  /** Условие срабатывания (из колонки «Условие») */
  condition: string
  /** Действие (из колонки «Действие») */
  action: string
  /** Пояснение (из колонки «Пояснение») */
  explanation: string
  /** Код поставщика, если условие связано с конкретным поставщиком */
  supplierCode?: string
}

/** Состояние загруженной матрицы правил */
export interface RuleMatrix {
  suppliers: Supplier[]
  rules: SupplierRule[]
  exceptions: Exception[]
}

/** Запись в логе */
export interface LogEntry {
  timestamp: string
  fileName: string
  params: RFQParams
  selectedSuppliers: string[]
  emailBody: string
  emailSubject?: string
  status: 'sent' | 'generated' | 'error'
  errorMessage?: string
}

/** Настройки SMTP (опционально, пока не реализовано) */
export interface SmtpConfig {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

/** Режим отправки */
export type SendMode = 'generate' | 'outlook'