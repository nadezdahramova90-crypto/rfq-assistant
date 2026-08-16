import XLSX from 'xlsx'
import { readFileSync } from 'fs'

const path = process.argv[2]
const wb = XLSX.read(readFileSync(path))
console.log('Sheets:', wb.SheetNames)
for (const name of wb.SheetNames) {
  const ws = wb.Sheets[name]
  const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
  console.log('\n===', name, '===')
  console.log('Rows:', data.length)
  data.slice(0, 50).forEach((r, i) => console.log(i, JSON.stringify(r)))
}
