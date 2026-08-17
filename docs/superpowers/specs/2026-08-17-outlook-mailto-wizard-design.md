# Outlook mailto wizard — design spec

Date: 2026-08-17  
Project: Автоматизация закупок печатных плат  
Status: approved in brainstorming; awaiting user review of this file

## Problem

Step 5 can generate RFQ emails and copy them to the clipboard. The UI also offers “Send via SMTP”, but SMTP is not implemented. Users still need a practical way to send one email per supplier from Outlook without a backend.

## Goal

Replace the non-working SMTP mode with “Open in Outlook”. After the user confirms the letter text, a small in-place wizard opens one `mailto:` draft per selected supplier. The user advances manually. The app treats a step as prepared as soon as Outlook is opened; it does not try to detect whether the message was actually sent.

## Decisions

- One email per supplier, not a combined To/BCC list.
- Sequential wizard: “Letter 1 of N”, then Next.
- After “Open in Outlook”, the current step is immediately marked prepared.
- SMTP is removed from the user-facing send modes.
- Implementation stays inside `EmailSection`; no new screen and no backend.

## Non-goals

- Real SMTP sending
- Detecting whether Outlook actually sent the mail
- Attaching the RFQ Excel file (`mailto:` cannot do this reliably)
- Opening all drafts at once
- Persisting send history across sessions
- Changing RFQ parsing, supplier matching, or the rules matrix

## User flow

1. User uploads RFQ, checks parameters, selects suppliers, edits subject/body as today.
2. Send mode toggle shows two options:
   - `Сгенерировать письма` (existing clipboard behaviour)
   - `Открыть в Outlook` (replaces SMTP)
3. Primary action becomes `Открыть письмо в Outlook` when Outlook mode is selected.
4. Clicking it starts the wizard below the letter editor. The editor stays visible so the user can still tweak the shared text before opening later letters.
5. Each wizard step shows:
   - `Письмо K из N`
   - supplier code
   - To and CC
   - subject preview
   - body preview (shared letter + automatic inserts)
   - buttons: `Открыть в Outlook`, `Следующее`, `Завершить`
6. `Открыть в Outlook` launches `mailto:` for the current supplier only and marks that supplier as opened.
7. `Следующее` moves to the next selected supplier. It does not auto-advance.
8. After the last supplier, or if the user clicks `Завершить`, show the existing success confirmation and write a log entry.
9. `Новый запрос` resets RFQ state and wizard state.

## UI placement

Keep the change in `src/components/EmailSection.tsx`.

- Remove the SMTP toggle button and related copy that claims mail was sent via SMTP.
- Keep generate mode unchanged: build one text block per supplier and copy it to the clipboard.
- Wizard is a compact panel under the existing Step 5 card, not a modal.

If a supplier has no email, the step still appears, `Открыть в Outlook` is disabled, and a warning tells the user they can skip with `Следующее`.

## State

Wizard state is local to `EmailSection`.

| Field | Meaning |
| --- | --- |
| `sendMode` | `'generate' \| 'outlook'` (replaces `'smtp' \| 'generate'`) |
| `wizardActive` | wizard panel is visible |
| `wizardIndex` | index into the ordered list of selected supplier codes |
| `openedCodes` | supplier codes for which `mailto:` was launched |

Shared letter fields stay in app store: `emailSubject`, `emailBody`, `selectedCodes`, `matchResultExt`.

`SmtpConfig` remains unused. Do not add SMTP settings UI. Update `SendMode` in `src/lib/types.ts` and default/store usage in `src/lib/store.tsx`. Remove SMTP-only branches in `EmailSection`.

## Data: building one letter

For supplier code `code`:

- `to` = `getSupplierContact(code, matrix).email`
- `cc` = `getSupplierContact(code, matrix).cc` if present
- `subject` = current `emailSubject`
- `body` = `buildFinalBody()` (user text + automatic inserts already used today)

`mailto:` URL:

```
mailto:<to>?subject=<encoded>&body=<encoded>&cc=<encoded if any>
```

Use `encodeURIComponent` for subject, body, and cc. Do not put multiple suppliers in one URL.

## Error handling

- No selected suppliers: do not start the wizard; show the existing warning.
- Current supplier has empty `to`: disable `Открыть в Outlook`, show warning, allow `Следующее`.
- `mailto:` URL is longer than 2000 characters: do not navigate; show a warning and copy that supplier’s letter text to the clipboard as fallback.
- `window.location.href = mailto` / `window.open` fails: show a short warning; keep the wizard on the same step.
- `Завершить` before the last supplier: allowed. Log only `openedCodes`.
- Generate mode with missing emails: still allowed, same as today (clipboard text can show `Кому: —`).

## Logging and completion

On wizard finish (last step completed or `Завершить`):

- `addLog` with:
  - `timestamp` local `ru-RU`
  - `fileName` from current RFQ
  - `params` copy
  - `selectedSuppliers` = `openedCodes` (not all selected codes)
  - `emailBody` = final shared body
  - `status` = `'generated'`
- Success panel copy must not say “запросы отправлены по SMTP”. Use wording that letters were opened in Outlook / prepared.
- Then the existing `Новый запрос` button resets RFQ via `resetRfq()` and local wizard state.

If the user opened zero letters and finishes, still close the wizard and show a warning rather than a success panel.

## Testing

Manual checks:

1. One supplier with email → one Outlook draft → success.
2. Several suppliers → index stays `K of N`; Next is required after Open.
3. Supplier without email → Open disabled; Next skips.
4. Generate mode still copies the combined text and does not open Outlook.
5. Finish mid-wizard logs only opened suppliers.
6. After success, New request clears RFQ, selection, letter, and wizard.
7. Long body: warning + clipboard fallback, wizard remains on the same supplier.
8. CC from the matrix appears in the `mailto:` cc parameter when present.

## Architecture notes

- One UI unit: wizard panel inside `EmailSection`.
- One helper unit: `src/lib/mailto.ts` builds the `mailto:` URL and reports if it exceeds 2000 characters. React state stays in `EmailSection`.
- Existing `getSupplierContact` and `buildFinalBody` stay the source of contact and letter content.
- No store fields for wizard index; reset happens when `resetRfq` runs or when `params` becomes null.

## Success criteria

A procurement user can, without SMTP and without a backend, open a separate Outlook draft for each selected supplier, with To/CC/subject/body filled, without losing their place in the list.
