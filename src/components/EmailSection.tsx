import { useEffect, useState } from 'react'
import { useApp } from '../lib/store'
import { getSupplierContact } from '../lib/supplierMatcher'
import { buildMailto, formatClipboardLetter } from '../lib/mailto'
import {
  buildDefaultEmailBody,
  depersonalizeEmailBody,
  personalizeEmailBody,
} from '../lib/emailTemplate'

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
    matrix,
  } = useApp()

  const [statusMessage, setStatusMessage] = useState('')
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [lastSentData, setLastSentData] = useState<{
    suppliers: string; count: number; timestamp: string
  } | null>(null)
  const [wizardActive, setWizardActive] = useState(false)
  const [wizardIndex, setWizardIndex] = useState(0)
  const [openedCodes, setOpenedCodes] = useState<string[]>([])
  const [wizardCodes, setWizardCodes] = useState<string[]>([])

  const defaultBody = params ? buildDefaultEmailBody(params) : ''

  useEffect(() => {
    setWizardActive(false)
    setWizardIndex(0)
    setOpenedCodes([])
    setWizardCodes([])
    setShowConfirmation(false)
    setStatusMessage('')
    setLastSentData(null)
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

  const previewCode = selectedCodes[0] ?? ''
  const previewContact = previewCode ? getSupplierContact(previewCode, matrix).contact : ''
  const displayBody = personalizeEmailBody(emailBody || defaultBody, previewContact)

  const currentCode = wizardCodes[wizardIndex] ?? ''
  const currentContact = currentCode
    ? getSupplierContact(currentCode, matrix)
    : { email: '', cc: '', contact: '' }
  const currentLetter = {
    to: currentContact.email,
    cc: currentContact.cc,
    subject: emailSubject,
    body: personalizeEmailBody(buildFinalBody(), currentContact.contact),
  }
  const currentMailto = currentCode
    ? buildMailto(currentLetter)
    : { ok: false as const, reason: 'missing-to' as const, url: '' }

  const startOutlookWizard = () => {
    if (!params) return
    if (selectedCodes.length === 0) {
      setStatusMessage('⚠️ Выберите хотя бы одного поставщика.')
      return
    }
    setWizardCodes([...selectedCodes])
    setWizardIndex(0)
    setOpenedCodes([])
    setShowConfirmation(false)
    setLastSentData(null)
    setStatusMessage('')
    setWizardActive(true)
  }

  const handleSend = () => {
    if (!params) return
    if (selectedCodes.length === 0) {
      setStatusMessage('⚠️ Выберите хотя бы одного поставщика.')
      return
    }

    if (sendMode === 'outlook') {
      startOutlookWizard()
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
      emailSubject,
      status: 'generated',
    })
    const text = selectedCodes
      .map((code) => {
        const contact = getSupplierContact(code, matrix)
        return formatClipboardLetter({
          to: contact.email,
          cc: contact.cc,
          subject: emailSubject,
          body: personalizeEmailBody(finalBody, contact.contact),
        })
      })
      .join('\n\n---\n\n')
    navigator.clipboard.writeText(text).then(() => {
      setStatusMessage(`✅ Письма сгенерированы (${selectedCodes.length} шт.). Текст скопирован в буфер обмена.`)
    })
    setLastSentData({
      suppliers: supplierNames,
      count: selectedCodes.length,
      timestamp: new Date().toLocaleString('ru-RU'),
    })
    setShowConfirmation(true)
  }

  const openCurrentMailto = () => {
    if (!currentMailto.ok) {
      if (currentMailto.reason === 'too-long') {
        navigator.clipboard.writeText(formatClipboardLetter(currentLetter)).then(() => {
          setStatusMessage('⚠️ Ссылка mailto слишком длинная. Текст письма скопирован в буфер обмена.')
        })
      }
      return
    }
    try {
      window.location.assign(currentMailto.url)
      setOpenedCodes((prev) => (prev.includes(currentCode) ? prev : [...prev, currentCode]))
      setStatusMessage(`✅ Письмо для ${currentCode} открыто в Outlook.`)
    } catch {
      setStatusMessage('⚠️ Не удалось открыть Outlook. Попробуйте ещё раз.')
    }
  }

  const finishWizard = () => {
    if (!params) return
    setWizardActive(false)
    if (openedCodes.length === 0) {
      setShowConfirmation(false)
      setLastSentData(null)
      setStatusMessage('⚠️ Ни одно письмо не было открыто в Outlook.')
      return
    }
    const finalBody = buildFinalBody()
    addLog({
      timestamp: new Date().toLocaleString('ru-RU'),
      fileName: params.fileName,
      params: { ...params },
      selectedSuppliers: [...openedCodes],
      emailBody: finalBody,
      emailSubject,
      status: 'generated',
    })
    setLastSentData({
      suppliers: openedCodes.join(', '),
      count: openedCodes.length,
      timestamp: new Date().toLocaleString('ru-RU'),
    })
    setShowConfirmation(true)
    setStatusMessage('')
  }

  const goNext = () => {
    if (wizardIndex >= wizardCodes.length - 1) {
      finishWizard()
      return
    }
    setWizardIndex((i) => i + 1)
    setStatusMessage('')
  }

  const handleNewRequest = () => {
    setWizardActive(false)
    setWizardIndex(0)
    setOpenedCodes([])
    setWizardCodes([])
    setShowConfirmation(false)
    setStatusMessage('')
    setLastSentData(null)
    resetRfq()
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
          Текст письма (английский шаблон; имя берётся из матрицы для каждого поставщика)
        </label>
        <textarea
          value={displayBody}
          onChange={(e) => setEmailBody(depersonalizeEmailBody(e.target.value, previewContact))}
          rows={10}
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
          disabled={wizardActive}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
            sendMode === 'generate' ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Сгенерировать письма
        </button>
        <button
          type="button"
          onClick={() => setSendMode('outlook')}
          disabled={wizardActive}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
            sendMode === 'outlook' ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Открыть в Outlook
        </button>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleSend}
          disabled={isProcessing || selectedCodes.length === 0 || wizardActive}
          className="rounded-md bg-green-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-green-700 transition disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
        >
          {sendMode === 'outlook' ? '📧 Открыть письмо в Outlook' : '📨 Отправить запросы'}
        </button>
        <span className="text-xs text-gray-400">
          {selectedCodes.length > 0
            ? `Выбрано поставщиков: ${selectedCodes.length}`
            : '⚠️ Выберите хотя бы одного поставщика'}
        </span>
      </div>

      {wizardActive && (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#0f172a]">
            Письмо {wizardIndex + 1} из {wizardCodes.length}
          </h3>
          <p className="text-sm text-gray-700">Поставщик: {currentCode}</p>
          <p className="text-sm text-gray-700">Контакт: {currentContact.contact || '—'}</p>
          <p className="text-sm text-gray-700">Кому: {currentContact.email || '—'}</p>
          {currentContact.cc ? (
            <p className="text-sm text-gray-700">Копия: {currentContact.cc}</p>
          ) : null}
          <p className="text-sm text-gray-700">Тема: {emailSubject}</p>
          <pre className="whitespace-pre-wrap rounded bg-white border border-blue-100 px-3 py-2 text-xs text-gray-700 max-h-40 overflow-y-auto">
            {currentLetter.body}
          </pre>
          {!currentContact.email && (
            <p className="text-sm text-amber-800">
              ⚠️ Для этого поставщика не указан email. Нажмите «Следующее», чтобы пропустить.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCurrentMailto}
              disabled={!currentContact.email}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Открыть в Outlook
            </button>
            <button
              type="button"
              onClick={goNext}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition"
            >
              Следующее
            </button>
            <button
              type="button"
              onClick={finishWizard}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition"
            >
              Завершить
            </button>
          </div>
        </div>
      )}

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
          {sendMode === 'outlook' ? (
            <>
              <h3 className="text-base font-semibold text-green-800">✅ Письма открыты в Outlook</h3>
              <p className="text-sm text-green-700">
                Письма открыты в Outlook для: {lastSentData.suppliers}.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold text-green-800">✅ Письма подготовлены</h3>
              <p className="text-sm text-green-700">
                Письма подготовлены для поставщиков: {lastSentData.suppliers}.
              </p>
            </>
          )}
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
            onClick={handleNewRequest}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 transition mt-1"
          >
            🔄 Новый запрос
          </button>
        </div>
      )}
    </div>
  )
}
