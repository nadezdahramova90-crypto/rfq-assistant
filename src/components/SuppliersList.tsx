import { useEffect, useState } from 'react'
import { useApp } from '../lib/store'
import { ALL_SUPPLIER_CODES } from '../lib/supplierMatcher'

/**
 * Шаг 4: Выбор поставщиков.
 * Показывает таблицу с приоритетами, email, особенностями.
 */
export default function SuppliersList() {
  const { params, matchResultExt, selectedCodes, setSelectedCodes, manualCodes, setManualCodes, allSuppliers } = useApp()
  const [showManualAdd, setShowManualAdd] = useState(false)

  const { suppliers, warnings } = matchResultExt

  // При изменении параметров — сбрасываем selection на рекомендованных
  useEffect(() => {
    if (params) {
      setSelectedCodes(suppliers.map((s) => s.code))
    }
  }, [params?.fileName, params?.layers, params?.thickness, params?.material, params?.isComplex, params?.isIpcClass3, params?.isSolderMask01, params?.xOut, params?.area, params?.orderType])

  const allCodes = [...suppliers.map((s) => s.code), ...manualCodes]

  const toggleSupplier = (code: string) => {
    setSelectedCodes(
      selectedCodes.includes(code)
        ? selectedCodes.filter((c) => c !== code)
        : [...selectedCodes, code],
    )
  }

  const availableForAdd = ALL_SUPPLIER_CODES.filter((c) => !allCodes.includes(c))

  const addSupplier = (code: string) => {
    if (!allCodes.includes(code)) {
      setManualCodes([...manualCodes, code])
      setSelectedCodes([...selectedCodes, code])
    }
    setShowManualAdd(false)
  }

  if (!params || suppliers.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-6 text-center text-sm text-gray-400">
        Загрузите RFQ, чтобы увидеть список рекомендованных поставщиков.
      </div>
    )
  }

  /** Получить текст особенности для поставщика */
  const getFeature = (code: string): string => {
    if (code === 'XJY') return '⚠️ +5 дней к сроку'
    if (code === 'ZXH' && Math.abs(params.thickness - 1.5) < 0.1) return 'Исключён (1.5 мм)'
    if (code === 'GIT') return 'Надёжный'
    if (code === 'IQP') return 'Высокотехнологичный'
    if (code === 'YXD') return 'Крупный завод'
    return ''
  }

  /** Приоритет-цвет */
  const priorityClass = (p: number) =>
    p === 1 ? 'text-green-600 font-bold' : p === 2 ? 'text-yellow-600 font-bold' : 'text-gray-400'

  const priorityLabel = (p: number) =>
    p === 1 ? '1 (основной)' : p === 2 ? '2' : '3 (резерв)'

  /** Рендерим список — сначала рекомендованные (с priority), потом ручные (без приоритета) */
  const displayItems = [
    ...suppliers.map((s) => ({ code: s.code, priority: s.priority, isManual: false })),
    ...manualCodes
      .filter((c) => !suppliers.some((s) => s.code === c))
      .map((c) => ({ code: c, priority: 99, isManual: true })),
  ]

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
      <h2 className="text-base font-semibold text-[#0f172a]">
        Шаг 4. Выберите поставщиков для запроса
      </h2>
      <p className="text-xs text-gray-500">
        Система подобрала поставщиков на основе параметров. Отметьте нужных галочками.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="pb-2 pr-2 w-8"></th>
              <th className="pb-2 pr-4">Приоритет</th>
              <th className="pb-2 pr-4">Поставщик</th>
              <th className="pb-2 pr-4 hidden sm:table-cell">Email</th>
              <th className="pb-2 pr-4 hidden md:table-cell">Контакт</th>
              <th className="pb-2">Особенности</th>
            </tr>
          </thead>
          <tbody>
            {displayItems.map((item) => {
              const supplierInfo = allSuppliers.find((s) => s.code === item.code)
              const checked = selectedCodes.includes(item.code)
              const feat = getFeature(item.code)
              return (
                <tr
                  key={item.code}
                  className={`border-b border-gray-100 last:border-0 cursor-pointer transition ${
                    checked ? 'bg-blue-50' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => toggleSupplier(item.code)}
                >
                  <td className="py-2.5 pr-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSupplier(item.code)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                  </td>
                  <td className={`py-2.5 pr-4 ${item.isManual ? 'text-gray-400' : priorityClass(item.priority)}`}>
                    {item.isManual ? 'Ручной' : priorityLabel(item.priority)}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-[#0f172a]">{item.code}</td>
                  <td className="py-2.5 pr-4 text-gray-400 hidden sm:table-cell">
                    {supplierInfo?.email || '—'}
                  </td>
                  <td className="py-2.5 pr-4 text-gray-500 hidden md:table-cell">
                    {supplierInfo?.contact || '—'}
                  </td>
                  <td className="py-2.5 text-xs">
                    {feat ? (
                      feat.includes('⚠️') ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-amber-800 text-[10px] font-medium whitespace-nowrap">
                          {feat}
                        </span>
                      ) : (
                        <span className="text-gray-500">{feat}</span>
                      )
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Ручное добавление */}
      <div>
        {showManualAdd ? (
          <div className="flex items-center gap-2">
            <select
              className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              value=""
              onChange={(e) => e.target.value && addSupplier(e.target.value)}
            >
              <option value="">— выберите —</option>
              {availableForAdd.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button type="button" onClick={() => setShowManualAdd(false)} className="rounded-md px-3 py-2 text-sm text-gray-500 hover:text-gray-700">
              Отмена
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowManualAdd(true)}
            disabled={availableForAdd.length === 0}
            className="rounded-md border border-dashed border-gray-300 px-4 py-2 text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ➕ Добавить поставщика
          </button>
        )}
      </div>

      {/* Предупреждения */}
      {selectedCodes.some((c) => c === 'XJY') && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          ⚠️ Выбран XJY — не забудьте добавить +5 дней к сроку.
        </div>
      )}
      {params.orderType === 'repeat' && (
        <div className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">
          ℹ️ Повторный заказ: проверьте ERP и сравните цену.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400">
        <span>Рекомендовано: {suppliers.length}</span>
        <span>Выбрано: {selectedCodes.length}</span>
        {selectedCodes.length < allCodes.length && (
          <button
            type="button"
            onClick={() => setSelectedCodes(allCodes)}
            className="text-blue-600 hover:underline"
          >
            Выбрать всех
          </button>
        )}
      </div>
    </div>
  )
}