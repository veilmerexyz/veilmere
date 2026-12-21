import test from 'node:test'
import assert from 'node:assert/strict'
import { decryptKeys, encryptKeys } from '../core/backup.ts'
import { generateKeys } from '../core/stealth.ts'

test('encrypted backup round trip, wrong password fails, nothing secret in the file', async () => {
  const k = generateKeys()
  const f = await encryptKeys(k, 'correct horse battery')
  assert.deepEqual(await decryptKeys(f, 'correct horse battery'), k)
  await assert.rejects(decryptKeys(f, 'wrong password!!'))
  const text = JSON.stringify(f)
  assert.ok(!text.includes(k.spendPrivateKey.slice(2)) && !text.includes(k.viewPrivateKey.slice(2)))
  await assert.rejects(encryptKeys(k, 'short'))
})
