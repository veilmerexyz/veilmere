import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPayLink, parsePayHash } from '../core/paylink.ts'
import { generateKeys } from '../core/stealth.ts'

test('link round trip keeps the meta-address in the fragment', () => {
  const k = generateKeys()
  const url = buildPayLink('https://x.test', { meta: k.metaAddress, label: 'Studio invoice', asset: 'eth', amount: '0.5' })
  assert.ok(url.startsWith('https://x.test/pay#'))
  const p = parsePayHash(new URL(url).hash)!
  assert.equal(p.meta, k.metaAddress)
  assert.equal(p.label, 'Studio invoice')
  assert.equal(p.asset, 'eth')
  assert.equal(p.amount, '0.5')
})
test('bad meta, bad asset and bad amount are dropped or refused', () => {
  assert.equal(parsePayHash('#nonsense'), null)
  const k = generateKeys()
  const p = parsePayHash('#' + k.metaAddress.replace('st:eth:0x', '') + '?asset=javascript:1&amount=-3')
  assert.ok(p)
  assert.equal(p?.asset, undefined)
  assert.equal(p?.amount, undefined)
})
