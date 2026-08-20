# Outlook mailto wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace unused SMTP with a Step 5 wizard that opens one Outlook `mailto:` draft per selected supplier.

**Architecture:** A pure helper `src/lib/mailto.ts` builds one `mailto:` URL and the clipboard fallback text. Wizard UI state stays local in `EmailSection`. `SendMode` becomes `'generate' | 'outlook'`. RFQ parsing, supplier matching, and the rules matrix stay unchanged.

**Tech Stack:** React 19, TypeScript, Vite 8, existing `getSupplierContact` from `src/lib/supplierMatcher.ts`. Tests for the helper run as a Node script (same style as `scripts/test-rfq-parser.mjs`).

## Global Constraints

- Russian UI copy only; do not add English user-facing strings.
- `MAILTO_MAX_LENGTH` is exactly `2000`.
- `SendMode` is `'generate' | 'outlook'` — no SMTP button, no SMTP settings UI.
- One `mailto:` URL contains exactly one supplier (`to` + optional `cc`).
- After `Открыть в Outlook`, mark the step prepared immediately; do not detect whether Outlook sent the mail.
- No RFQ attachments, no backend, no session history persistence.
- Do not modify `src/lib/rfqParser.ts` or `src/lib/supplierMatcher.ts` except by calling `getSupplierContact`.
- Query string order: `mailto:<to>?subject=<encoded>&body=<encoded>` and `&cc=<encoded>` only if `cc` is non-empty.

## File map

- Create: `src/lib/mailto.ts` — `buildMailto`, `formatClipboardLetter`, `MAILTO_MAX_LENGTH`
- Create: `scripts/test-mailto.mjs` — Node assertions against a local copy of the helper used only until the TypeScript file exists; after Task 1 the script imports nothing from React and re-implements the same functions in the test file so Node can run without a TS loader. Keep the test functions byte-for-byte aligned with `src/lib/mailto.ts` (no types).
- Modify: `src/lib/types.ts` — `SendMode`
- Modify: `src/components/EmailSection.tsx` — Outlook mode, wizard, logging, success copy
- Unchanged: `src/lib/store.tsx` (already defaults `sendMode` to `'generate'`; type change is enough)
- Unchanged: `SmtpConfig` in `types.ts` (leave unused)

---

### Task 1: mailto helper

**Files:**
- Create: `src/lib/mailto.ts`
- Create: `scripts/test-mailto.mjs`
- Modify: `package.json` (add `test:mailto` script)

**Interfaces:**
- Consumes: nothing from the app
- Produces:
  - `export const MAILTO_MAX_LENGTH = 2000`
  - `export type MailtoLetter = { to: string; cc?: string; subject: string; body: string }`
  - `export type MailtoResult = { ok: true; url: string } | { ok: false; reason: 'missing-to' | 'too-long'; url: string }`
  - `export function buildMailto(letter: MailtoLetter): MailtoResult`
  - `export function formatClipboardLetter(letter: MailtoLetter): string`

- [ ] **Step 1: Write the failing test script**

Create `scripts/test-mailto.mjs` with this exact content:

```javascript
import assert from 'node:assert/strict'

const MAILTO_MAX_LENGTH = 2000

/**
 * These functions are the test oracle. After src/lib/mailto.ts exists,
 * copy any fix into both files so they stay aligned.
 */
function buildMailto(letter) {
  throw new Error('not implemented')
}

function formatClipboardLetter(letter) {
  throw new Error('not implemented')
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
```

- [ ] **Step 2: Run test to verify it fails**

Run from the repo root:

```powershell
node scripts/test-mailto.mjs
```

Expected: `not ok - buildMailto encodes subject body and cc` and `Error: not implemented`.

- [ ] **Step 3: Write minimal implementation in the test file, then port to TypeScript**

Replace the two throwing functions in `scripts/test-mailto.mjs` with:

```javascript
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
```

Create `src/lib/mailto.ts`:

```typescript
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
```

Add this script to `package.json` next to `"generate-matrix"`:

```json
"test:mailto": "node scripts/test-mailto.mjs"
```

- [ ] **Step 4: Run tests and typecheck**

```powershell
node scripts/test-mailto.mjs
npx tsc --noEmit
```

Expected: `all tests passed` and `tsc` exits 0.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/mailto.ts scripts/test-mailto.mjs package.json
git commit -m "Add mailto URL helper with Node tests."
```

---

### Task 2: Replace SMTP with Outlook mode (generate path unchanged)

**Files:**
- Modify: `src/lib/types.ts` (the `SendMode` line at the bottom of the file)
- Modify: `src/components/EmailSection.tsx`

**Interfaces:**
- Consumes: `SendMode` from `src/lib/types.ts`; `formatClipboardLetter` from `src/lib/mailto.ts`
- Produces: UI toggle `'generate' | 'outlook'`; generate-mode clipboard send with no SMTP branch

- [ ] **Step 1: Change the SendMode type**

In `src/lib/types.ts` replace:

```typescript
export type SendMode = 'smtp' | 'generate'
```

with:

```typescript
export type SendMode = 'generate' | 'outlook'
```

Leave `SmtpConfig` in place. Do not add SMTP settings UI.

- [ ] **Step 2: Update EmailSection send-mode toggle and generate handler**

In `src/components/EmailSection.tsx`:

1. Add import:

```typescript
import { formatClipboardLetter } from '../lib/mailto'
```

2. Replace the SMTP guard and SMTP branch inside `handleSend` so generate mode always copies text. `handleSend` must become:

```typescript
  const handleSend = () => {
    if (!params) return
    if (selectedCodes.length === 0) {
      setStatusMessage('⚠️ Выберите хотя бы одного поставщика.')
      return
    }

    const finalBody = buildFinalBody()
    const supplierNames = selectedCodes.join(', ')

    if (sendMode === 'outlook') {
      setStatusMessage('⚠️ Мастер Outlook ещё не подключён.')
      return
    }

    addLog({
      timestamp: new Date().toLocaleString('ru-RU'),
      fileName: params.fileName,
      params: { ...params },
      selectedSuppliers: selectedCodes,
      emailBody: finalBody,
      status: 'generated',
    })

    const text = selectedCodes
      .map((code) => {
        const contact = getSupplierContact(code, matrix)
        return formatClipboardLetter({
          to: contact.email,
          cc: contact.cc,
          subject: emailSubject,
          body: finalBody,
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
```

The `outlook` early-return is a temporary stub for this task only. Task 3 replaces it with wizard start. Do not leave this stub after Task 3.

3. Replace the two mode buttons with:

```tsx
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
          onClick={() => setSendMode('outlook')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            sendMode === 'outlook' ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Открыть в Outlook
        </button>
      </div>
```

4. Change the primary button label:

```tsx
          {sendMode === 'outlook' ? '📧 Открыть письмо в Outlook' : '📨 Отправить запросы'}
```

5. Change the confirmation title and body so they never mention SMTP:

```tsx
          <h3 className="text-base font-semibold text-green-800">✅ Письма подготовлены</h3>
          <p className="text-sm text-green-700">
            Письма подготовлены для поставщиков: {lastSentData.suppliers}.
          </p>
```

There must be no remaining `'smtp'` string in `src/`.

- [ ] **Step 3: Typecheck**

```powershell
npx tsc --noEmit
```

Expected: exit 0. If `tsc` reports `'smtp'` is not assignable to `SendMode`, remove that occurrence.

- [ ] **Step 4: Manual check**

```powershell
npm run dev
```

Verify:
1. Step 5 shows `Сгенерировать письма` and `Открыть в Outlook` (no SMTP).
2. Generate mode still copies letters and shows the green confirmation.
3. Outlook mode + primary click shows the stub warning and does not copy/open mail.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/types.ts src/components/EmailSection.tsx
git commit -m "Replace unused SMTP mode with Outlook send mode."
```

---

### Task 3: In-place Outlook wizard

**Files:**
- Modify: `src/components/EmailSection.tsx`

**Interfaces:**
- Consumes: `buildMailto`, `formatClipboardLetter` from `src/lib/mailto.ts`; `getSupplierContact(code, matrix)` from `src/lib/supplierMatcher.ts`
- Produces: local wizard state `wizardActive`, `wizardIndex`, `openedCodes`, `wizardCodes`; handlers `startOutlookWizard`, `openCurrentMailto`, `goNext`, `finishWizard`

- [ ] **Step 1: Add wizard state and reset**

At the top of `EmailSection`, next to the other `useState` calls, add:

```typescript
  const [wizardActive, setWizardActive] = useState(false)
  const [wizardIndex, setWizardIndex] = useState(0)
  const [openedCodes, setOpenedCodes] = useState<string[]>([])
  const [wizardCodes, setWizardCodes] = useState<string[]>([])
```

Add import:

```typescript
import { buildMailto, formatClipboardLetter } from '../lib/mailto'
```

(Remove the Task 2 stub import of only `formatClipboardLetter` if it is now duplicated.)

Reset wizard when the RFQ file changes. Place this effect with the other effects, before `if (!params) return null`:

```typescript
  useEffect(() => {
    setWizardActive(false)
    setWizardIndex(0)
    setOpenedCodes([])
    setWizardCodes([])
    setShowConfirmation(false)
    setStatusMessage('')
    setLastSentData(null)
  }, [params?.fileName])
```

- [ ] **Step 2: Replace handleSend stub with wizard handlers**

Replace `handleSend` and add these functions in `EmailSection` (keep `buildFinalBody` as it is today):

```typescript
  const currentCode = wizardCodes[wizardIndex] ?? ''
  const currentContact = currentCode ? getSupplierContact(currentCode, matrix) : { email: '', cc: '' }
  const currentLetter = {
    to: currentContact.email,
    cc: currentContact.cc,
    subject: emailSubject,
    body: buildFinalBody(),
  }
  const currentMailto = currentCode ? buildMailto(currentLetter) : { ok: false as const, reason: 'missing-to' as const, url: '' }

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
      status: 'generated',
    })
    const text = selectedCodes
      .map((code) => {
        const contact = getSupplierContact(code, matrix)
        return formatClipboardLetter({
          to: contact.email,
          cc: contact.cc,
          subject: emailSubject,
          body: finalBody,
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
```

Primary button: disable while the wizard is active:

```tsx
          disabled={isProcessing || selectedCodes.length === 0 || wizardActive}
```

Confirmation `Новый запрос` must call `handleNewRequest` instead of only `resetRfq()`.

- [ ] **Step 3: Render the wizard panel**

Insert this block after the primary-action row and before the status/confirmation blocks. The subject/body editor stays visible above.

```tsx
      {wizardActive && (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#0f172a]">
            Письмо {wizardIndex + 1} из {wizardCodes.length}
          </h3>
          <p className="text-sm text-gray-700">Поставщик: {currentCode}</p>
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
```

Outlook success copy when `showConfirmation && lastSentData && sendMode === 'outlook'`:

```tsx
          <h3 className="text-base font-semibold text-green-800">✅ Письма открыты в Outlook</h3>
          <p className="text-sm text-green-700">
            Письма открыты в Outlook для: {lastSentData.suppliers}.
          </p>
```

Keep the generate-mode confirmation from Task 2 (`Письма подготовлены`) when `sendMode === 'generate'`.

- [ ] **Step 4: Typecheck and helper tests**

```powershell
node scripts/test-mailto.mjs
npx tsc --noEmit
```

Expected: `all tests passed` and `tsc` exits 0. Confirm `rg smtp src` (or Select-String) finds no `'smtp'` in `src/components` or `src/lib/types.ts` except unused `SmtpConfig` comments/fields.

- [ ] **Step 5: Manual checks from the spec**

```powershell
npm run dev
```

Walk this list:

1. One supplier with email → wizard `Письмо 1 из 1` → `Открыть в Outlook` opens a draft → `Следующее` or `Завершить` → success `Письма открыты в Outlook`.
2. Several suppliers → index stays until `Следующее`; Open does not auto-advance.
3. Supplier without email → `Открыть в Outlook` disabled; `Следующее` skips.
4. Generate mode copies combined text and does not open Outlook.
5. `Завершить` mid-wizard: log/`lastSentData` lists only opened codes.
6. `Завершить` with zero opens: warning `Ни одно письмо не было открыто в Outlook`, no green success panel.
7. Long body (>2000 URL): warning + clipboard, same supplier, not added to `openedCodes`.
8. CC from the matrix appears in the wizard and in the `mailto` `cc` parameter.
9. `Новый запрос` clears RFQ, letter, and wizard. Loading another RFQ does not reopen the old wizard.

- [ ] **Step 6: Commit**

```powershell
git add src/components/EmailSection.tsx
git commit -m "Add sequential Outlook mailto wizard on step 5."
```

---

## Spec coverage

| Spec requirement | Task |
| --- | --- |
| Replace SMTP with Outlook | Task 2 |
| One mailto per supplier | Task 1 + Task 3 |
| Sequential wizard, no auto-advance | Task 3 |
| Mark prepared immediately after open | Task 3 `openCurrentMailto` |
| Wizard inside EmailSection, editor stays | Task 3 |
| Local wizard state | Task 3 |
| `mailto:` encode + cc omitted if empty | Task 1 |
| Missing email: disable Open, allow Next | Task 3 |
| URL > 2000: no navigate, clipboard, stay | Task 3 |
| Open failure: warning, same step | Task 3 |
| Finish early logs `openedCodes` | Task 3 |
| Zero opens: warning, no success | Task 3 |
| Success copy without SMTP | Task 2 + Task 3 |
| New request resets wizard | Task 3 |
| Generate mode unchanged | Task 2 |
| No parser/matcher/backend/history/attachments | Global constraints |
