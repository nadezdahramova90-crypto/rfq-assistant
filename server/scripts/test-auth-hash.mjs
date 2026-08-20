import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'

const hash = await bcrypt.hash('secret', 10)
assert.equal(await bcrypt.compare('secret', hash), true)
console.log('ok - bcrypt works')
