import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAnnouncement, deriveStealth, generateKeys } from '../core/stealth.ts'
import { parseViewKey, paymentsCsv, toViewKey } from '../core/viewkey.ts'

test('a view key finds payments and carries no spending private key', () => {
  const k = generateKeys()
  const vk = toViewKey(k)
  assert.ok(!vk.includes(k.spendPrivateKey.slice(2)))
  const v = parseViewKey(vk)
  assert.equal(v.metaAddress, k.metaAddress)
  const p = deriveStealth(k.metaAddress)
  assert.equal(checkAnnouncement(p.ephemeralPublicKey, p.viewTag, v.viewPrivateKey, v.spendPublicKey), p.stealthAddress)
  // A payment to someone else never resolves to an address of this account.
  const q = deriveStealth(generateKeys().metaAddress)
  assert.notEqual(checkAnnouncement(q.ephemeralPublicKey, q.viewTag, v.viewPrivateKey, v.spendPublicKey), q.stealthAddress)
})

test('bad view keys are refused with a reason', () => {
  assert.throws(() => parseViewKey('st:eth:0x00'), /starts with vk:eth:0x/)
  assert.throws(() => parseViewKey('vk:eth:0x1234'), /130 hex/)
  assert.throws(() => parseViewKey('vk:eth:0x' + '0'.repeat(130)), /not valid/)
})

test('payments CSV quotes values that need it', () => {
  const csv = paymentsCsv([{ block: '1', tx: '0xab', address: '0xcd', asset: 'ETH', announced: '1.5', holds: '1.5 ETH, 2 USDG' }])
  assert.equal(csv, 'block,transaction,one_time_address,asset,announced_amount,holds_now\n1,0xab,0xcd,ETH,1.5,"1.5 ETH, 2 USDG"\n')
})
