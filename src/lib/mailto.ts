export const MAILTO_MAX_LENGTH = 2000

export type MailtoLetter = {
  to: string
  cc?: string
  subject: string
  body: string
}

export type MailtoResult =
  | { ok: true; url: string }
  | { ok: false; reason: 'missing-to' | 'too-long'; url: string }

export function buildMailto(letter: MailtoLetter): MailtoResult {
  const to = (letter.to || '').trim()
  if (!to) return { ok: false, reason: 'missing-to', url: '' }

  const params = [
    `subject=${encodeURIComponent(letter.subject || '')}`,
    `body=${encodeURIComponent(letter.body || '')}`,
  ]
  const cc = (letter.cc || '').trim()
  if (cc) params.push(`cc=${encodeURIComponent(cc)}`)

  const url = `mailto:${to}?${params.join('&')}`
  if (url.length > MAILTO_MAX_LENGTH) {
    return { ok: false, reason: 'too-long', url }
  }
  return { ok: true, url }
}

export function formatClipboardLetter(letter: MailtoLetter): string {
  const to = (letter.to || '').trim() || '—'
  const cc = (letter.cc || '').trim()
  const ccLine = cc ? `Копия: ${cc}\n` : ''
  return `Кому: ${to}\n${ccLine}Тема: ${letter.subject}\n\n${letter.body}`
}
