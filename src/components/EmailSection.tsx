import { useEffect, useState } from 'react'
import { useApp } from '../lib/store'
import { CONTACTS } from '../lib/supplierMatcher'
import type { LogEntry } from '../lib/types'

export default function EmailSection() {
  const {
    params,
    selectedCodes,
    matchResultExt,
    emailSubject,
    setEmailSubject,
    emailBody,
    setEmailBody,
    sendMode,
    setSendMode,
    addLog,
    isProcessing,
    resetRfq,
  } = useApp()

  const [statusMessage, setStatusMessage] = useState('')
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [lastSentData, setLastSentData] = useState<{
    suppliers: string; count: number; timestamp: string
  } | null>(null)

  const defaultBody = params
    ? `Уважаемые коллеги,

Просим вас предоставить коммерческое предложение на печатные платы согласно приложенному RFQ.

Параметры:
- Материал: ${params.material}
- Слоёв: ${params.layers}
- Толщина: ${params.thickness} мм
${params.isComplex ? '- Сложная плата (IPC Class 3 / узкая маска)\n' : ''}${params.area > 0 ? `- Площадь: ${params.area} кв.м\n` : ''}${params.xOut ? '- X-Out: разрешён\n' : ''}
Сроки и условия просим указать в ответном письме.

С уважением,
Менеджер по снабжению`
    : ''

  useEffect(() => {
    if (params && !emailBody) {
      setEmailBody(defaultBody)
    }
  }, [params?.fileName])

  const autoInserts: string[] = [...matchResultExt.emailInserts]
  if (!autoInserts.some((s) => s.includes('+5 дней')) && selectedCodes.includes('XJY')) {
    autoInserts.push('Для XJY просим учесть +5 дней на согласование.')
  }

  const buildFinalBody = () => {
    let body = emailBody || defaultBody
    for (const ins of autoInserts) {
      if (!body.includes(ins)) body += `\n\n${ins}`
    }
    return body
  }

  const handleSend = () => {
    if (!params) return
    if (selectedCodes.length === 0) {
      setStatusMessage('⚠️ Выберите хотя бы одного поставщика.')
      return
    }

    const missing = selectedCodes.filter((c) => !CONTACTS[c as keyof typeof CONTACTS]?.email)
    if (missing.length > 0 && sendMode === 'smtp') {
      setStatusMessage(`⚠️ Для поставщика ${missing.join(', ')} не указан email. Проверьте файл правил.`)
      return
    }

    const finalBody = buildFinalBody()
    const supplierNames = selectedCodes.join(', ')

    addLog({
      timestamp: new Date().toLocaleString('ru-RU'),
      fileName: params.fileName,
      params: { ...params },
      selectedSuppliers: selectedCodes,
      emailBody: finalBody,
      status: sendMode === 'smtp' ? 'sent' : 'generated',
    })

    if (sendMode === 'smtp') {
      setStatusMessage(`✅ Запросы отправлены поставщикам: ${supplierNames}`)
    } else {
      const text = selectedCodes
        .map((code) => {
          const contact = CONTACTS[code as keyof typeof CONTACTS]
          return `Кому: ${contact?.email || '—'}\n${contact?.cc ? `Копия: ${contact.cc}\n` : ''}Тема: ${emailSubject}\n\n${finalBody}`
        })
        .join('\n\n---\n\n')
      navigator.clipboard.writeText(text).then(() => {
        setStatusMessage(`✅ Письма сгенерированы (${selectedCodes.length} шт.). Текст скопирован в буфер обмена.`)
      })
    }

    setLastSentData({
      suppliers: supplierNames,
      count: selectedCodes.length,
      timestamp: new Date().toLocaleString('ru-RU'),
    })
    setShowConfirmation(true)
  }

  if (!params) return null

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-4">
      <h2 className="text-base font-semibold text-[#0f172a]">
        Шаг 5. Проверьте текст письма
      </h2>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Тема письма</label>
        <input
          type="text"
          value={emailSubject}
          onChange={(e) => setEmailSubject(e.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Текст письма (вы можете отредактировать перед отправкой)
        </label>
        <textarea
          value={emailBody || defaultBody}
          onChange={(e) => setEmailBody(e.target.value)}
          rows={8}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none font-mono"
        />
      </div>

      {autoInserts.length > 0 && (
        <div>
          <p className="text-xs text-gray-400 mb-1">Автоматические вставки (будут добавлены в конец письма):</p>
          <div className="space-y-1">
            {autoInserts.map((ins, i) => (
              <div key={i} className="rounded bg-gray-100 px-3 py-2 text-sm text-gray-600 border border-gray-200">
                {ins}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <label className="text-sm text-gray-600">Режим отправки:</label>
        <button
          type="button"
          onClick={() => setSendMode('generate')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            sendMode === 'generate' ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Сгенерировать письма
        </button>
        <button
          type="button"
          onClick={() => setSendMode('smtp')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            sendMode === 'smtp' ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Отправить по SMTP
        </button>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleSend}
          disabled={isProcessing || selectedCodes.length === 0}
          className="rounded-md bg-green-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-green-700 transition disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
        >
          📨 Отправить запросы
        </button>
        <span className="text-xs text-gray-400">
          {selectedCodes.length > 0
            ? `Выбрано поставщиков: ${selectedCodes.length}`
            : '⚠️ Выберите хотя бы одного поставщика'}
        </span>
      </div>

      {statusMessage && !showConfirmation && (
        <div className={`rounded-md px-3 py-2 text-sm ${
          statusMessage.startsWith('✅') ? 'bg-green-50 text-green-800'
          : statusMessage.startsWith('⚠️') ? 'bg-amber-50 text-amber-800'
          : 'bg-blue-50 text-blue-800'
        }`}>
          {statusMessage}
        </div>
      )}

      {showConfirmation && lastSentData && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 space-y-2">
          <h3 className="text-base font-semibold text-green-800">✅ Запросы отправлены</h3>
          <p className="text-sm text-green-700">
            Запросы успешно отправлены поставщикам: {lastSentData.suppliers}.
          </p>
          <div className="text-xs text-green-600 space-y-1">
            <p>Дата и время: {lastSentData.timestamp}</p>
            <p>
              Параметры платы: {params.material}, {params.layers} слоя, {params.thickness} мм
              {params.xOut ? ', X-Out YES' : ''}
            </p>
            <p>Количество писем: {lastSentData.count}</p>
          </div>
          <button
            type="button"
            onClick={() => { resetRfq(); setShowConfirmation(false); setStatusMessage('') }}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 transition mt-1"
          >
            🔄 Новый запрос
          </button>
        </div>
      )}
    </div>
  )
}