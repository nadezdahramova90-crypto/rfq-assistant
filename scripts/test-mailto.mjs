import assert from 'node:assert/strict'

const MAILTO_MAX_LENGTH = 2000

/**
 * These functions are the test oracle. After src/lib/mailto.ts exists,
 * copy any fix into both files so they stay aligned.
 */
function buildMailto(letter) {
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

function formatClipboardLetter(letter) {
  const to = (letter.to || '').trim() || '—'
  const cc = (letter.cc || '').trim()
  const ccLine = cc ? `Копия: ${cc}\n` : ''
  return `Кому: ${to}\n${ccLine}Тема: ${letter.subject}\n\n${letter.body}`
}

function run(name, fn) {
  try {
    fn()
    console.log(`ok - ${name}`)
  } catch (err) {
    console.error(`not ok - ${name}`)
    throw err
  }
}

run('buildMailto encodes subject body and cc', () => {
  const result = buildMailto({
    to: 'fcw@example.com',
    cc: 'copy@example.com',
    subject: 'RFQ: board & test',
    body: 'Hello\n\nLine 2',
  })
  assert.equal(result.ok, true)
  assert.equal(
    result.url,
    `mailto:fcw@example.com?subject=${encodeURIComponent('RFQ: board & test')}&body=${encodeURIComponent('Hello\n\nLine 2')}&cc=${encodeURIComponent('copy@example.com')}`,
  )
})

run('buildMailto omits cc when empty', () => {
  const result = buildMailto({
    to: 'fcw@example.com',
    cc: '',
    subject: 'RFQ',
    body: 'Hi',
  })
  assert.equal(result.ok, true)
  assert.equal(
    result.url,
    `mailto:fcw@example.com?subject=${encodeURIComponent('RFQ')}&body=${encodeURIComponent('Hi')}`,
  )
  assert.equal(result.url.includes('cc='), false)
})

run('buildMailto rejects missing to', () => {
  const result = buildMailto({
    to: '',
    subject: 'RFQ',
    body: 'Hi',
  })
  assert.deepEqual(result, { ok: false, reason: 'missing-to', url: '' })
})

run('buildMailto rejects urls longer than 2000', () => {
  const result = buildMailto({
    to: 'fcw@example.com',
    subject: 'RFQ',
    body: 'x'.repeat(2500),
  })
  assert.equal(result.ok, false)
  if (!result.ok) assert.equal(result.reason, 'too-long')
  assert.ok(result.url.length > MAILTO_MAX_LENGTH)
})

run('formatClipboardLetter includes optional cc', () => {
  const withCc = formatClipboardLetter({
    to: 'fcw@example.com',
    cc: 'copy@example.com',
    subject: 'RFQ',
    body: 'Hi',
  })
  assert.equal(
    withCc,
    'Кому: fcw@example.com\nКопия: copy@example.com\nТема: RFQ\n\nHi',
  )

  const withoutTo = formatClipboardLetter({
    to: '',
    subject: 'RFQ',
    body: 'Hi',
  })
  assert.equal(withoutTo, 'Кому: —\nТема: RFQ\n\nHi')
})

console.log('all tests passed')
