import { useEffect } from 'react'
import { useApp } from '../lib/store'

/**
 * Лог действий (раскрывающийся), данные с сервера.
 */
export default function LogPanel() {
  const { log, loadLogs, logsLoading, logError } = useApp()

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  if (logsLoading && log.length === 0 && !logError) return null

  if (log.length === 0 && !logError) return null

  return (
    <details className="rounded-lg border border-gray-200 bg-white" open>
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#0f172a] hover:text-blue-600 flex items-center justify-between">
        <span>📋 Лог действий ({log.length} записей)</span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            loadLogs()
          }}
          className="ml-2 rounded border border-gray-300 px-2 py-0.5 text-xs font-normal text-gray-600 hover:bg-gray-50"
        >
          {logsLoading ? '⏳' : '↻ Обновить'}
        </button>
      </summary>
      {logError ? (
        <p className="px-4 pb-2 text-xs text-amber-700">{logError}</p>
      ) : null}
      <div className="max-h-60 overflow-y-auto px-4 pb-3 space-y-1">
        {log.map((entry, i) => {
          const isRfq = entry.params?.fileName
          const isSend = entry.selectedSuppliers.length > 0

          let actionText = ''
          if (isRfq && !isSend) {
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
