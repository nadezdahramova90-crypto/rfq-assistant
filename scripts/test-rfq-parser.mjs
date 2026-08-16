import XLSX from 'xlsx'
import { readFileSync } from 'fs'

const cases = [
  {
    file: 'rfq/PE26081301VNV-001681!.xlsx',
    expected: {
      orderType: 'new',
      material: 'FR4',
      orderNumber: 'PE26081301VNV-001681',
    },
  },
  {
    file: 'rfq/PE26042101EB-001886.xlsx',
    expected: {
      orderType: 'repeat',
      material: 'FR4',
      orderNumber: 'PE26010601MG-001886',
      layers: 2,
      thickness: 1.2,
    },
  },
]

function normalizeLabel(label) {
  return String(label).trim().toLowerCase().replace(/\s+/g, ' ').replace(/:$/, '')
}

function isPreviousOrderRef(value) {
  return /^PE\d[\w-]*/i.test(value.trim())
}

function parseOrderType(repeated) {
  const s = repeated.trim()
  if (!s) return 'new'
  if (/^new$/i.test(s) || /^no$/i.test(s)) return 'new'
  if (isPreviousOrderRef(s)) return 'repeat'
  if (/repeat|повтор|re-order|yes|да/i.test(s)) return 'repeat'
  return 'new'
}

function normalizeMaterial(raw) {
  const s = raw.toLowerCase()
  if (s.includes('ro4003') || s.includes('rogers') || s.includes('ro4350')) return 'Rogers'
  if (/\bal\b/.test(s) || s.includes('alumin') || s.includes('алюмин')) return 'AL'
  if (s.includes('hitg') || s.includes('high tg') || s.includes('tg150')) return 'FR4 High TG'
  if (s.includes('fr-4') || s.includes('fr4') || s.includes('tg135') || s.includes('tg140')) return 'FR4'
  return 'FR4'
}

function parseFile(file) {
  const wb = XLSX.read(readFileSync(file))
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['RFQ'], { header: 1, defval: '' })
  const fields = new Map()
  for (const row of rows) {
    const label = normalizeLabel(row[0] ?? '')
    if (!label) continue
    const value = String(row[2] ?? '').trim() || (label.includes('rfq') ? String(row[1] ?? '').trim() : '')
    if (value) fields.set(label, value)
  }

  const rfqNumber = fields.get('rfq for supplier #') ?? ''
  const repeated = fields.get('repeated') ?? ''
  const orderType = parseOrderType(repeated)
  const previousOrderNumber = isPreviousOrderRef(repeated) ? repeated.trim() : ''

  return {
    orderType,
    material: normalizeMaterial(fields.get('pcb material') ?? ''),
    orderNumber:
      orderType === 'repeat' && previousOrderNumber ? previousOrderNumber : rfqNumber,
    layers: parseInt(fields.get('qty of layers') ?? '') || 2,
    thickness: parseFloat(fields.get('finished pcb thickness (mm)') ?? '') || 1.6,
  }
}

let ok = true
for (const { file, expected } of cases) {
  const result = parseFile(file)
  console.log('\n', file, result)
  for (const [key, val] of Object.entries(expected)) {
    if (result[key] !== val) {
      console.error(`  FAIL ${key}: expected ${val}, got ${result[key]}`)
      ok = false
    }
  }
}
console.log(ok ? '\n✅ All checks passed' : '\n❌ Some checks failed')
process.exit(ok ? 0 : 1)
