import { useApp } from '../lib/store'

/**
 * Лог действий сессии (раскрывающийся).
 */
export default function LogPanel() {
  const { log } = useApp()

  if (log.length === 0) return null

  return (
    <details className="rounded-lg border border-gray-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#0f172a] hover:text-blue-600">
        📋 Лог действий ({log.length} записей)
      </summary>
      <div className="max-h-60 overflow-y-auto px-4 pb-3 space-y-1">
        {log.map((entry, i) => {
          const isRules = entry.fileName && !entry.params?.fileName
          const isRfq = entry.params?.fileName
          const isSend = entry.selectedSuppliers.length > 0

          let actionText = ''
          if (isRules && !isRfq && !isSend) {
            actionText = `Загружены правила: ${entry.fileName}`
          } else if (isRfq && !isSend) {
            actionText = `Загружен RFQ: ${entry.fileName}`
          } else if (isSend) {
            actionText = `Отправлены запросы (${entry.selectedSuppliers.length} писем): ${entry.selectedSuppliers.join(', ')}`
          } else {
            actionText = entry.fileName
          }

          return (
            <div
              key={i}
              className="flex items-start gap-2 rounded bg-gray-50 px-3 py-1.5 text-xs text-gray-600"
            >
              <span className="whitespace-nowrap text-gray-400">
                {entry.timestamp.split(', ')[1] || entry.timestamp}
              </span>
              <span>{actionText}</span>
            </div>
          )
        })}
      </div>
    </details>
  )
}