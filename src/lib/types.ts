/* ============================================================
 * Типы данных для приложения "Умный помощник закупщика PCB"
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
  /** Сложная плата (IPC Class 3 / узкая маска) */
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
  /** Условие — минимальное количество слоёв (0 — любое) */
  minLayers: number
  /** Условие — максимальное количество слоёв (0 — любое) */
  maxLayers: number
  /** Материал (FR4 / алюминий / *) */
  material: string
  /** Для сложных плат? true — только сложные, false — только простые, undefined — любые */
  complexOnly?: boolean
  /** Максимальная толщина (0 — любая) */
  maxThickness: number
  /** Минимальная площадь */
  minArea: number
  /** Список кодов поставщиков, подходящих под правило */
  supplierCodes: string[]
}

/** Исключение (спецправило) */
export interface Exception {
  /** Тип исключения: 'exclude_supplier' | 'warning' | 'email_insert' */
  type: 'exclude_supplier' | 'warning' | 'email_insert'
  /** Условие — какой поставщик (код) */
  supplierCode?: string
  /** Условие — параметр, например thickness > 1.5 */
  condition?: string
  /** Действие: текст предупреждения или правило исключения */
  action: string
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
export type SendMode = 'smtp' | 'generate'