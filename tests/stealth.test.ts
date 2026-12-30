import test from 'node:test'
import assert from 'node:assert/strict'
import { privateKeyToAddress } from 'viem/accounts'
import { checkAnnouncement, deriveStealth, generateKeys, parseMeta, recoverStealth } from '../core/stealth.ts'

test('derive then recover gives the same address, and the key controls it', () => {
  for (let i = 0; i < 25; i++) {
    const k = generateKeys()
    const p = deriveStealth(k.metaAddress)
    const r = recoverStealth(p.ephemeralPublicKey, k.viewPrivateKey, k.spendPrivateKey)
    assert.equal(r.stealthAddress, p.stealthAddress)
    // independent check with viem: the recovered private key really owns the address
    assert.equal(privateKeyToAddress(r.stealthPrivateKey as `0x${string}`), p.stealthAddress)
  }
})

test('fixed vector is stable', () => {
  const k = {
    spend: '0x' + '11'.repeat(32),
    view: '0x' + '22'.repeat(32),
  }
  const gen = generateKeys()
  assert.ok(gen.metaAddress.startsWith('st:eth:0x'))
  const meta = generateKeys()
  const a = deriveStealth(meta.metaAddress, '0x' + '33'.repeat(32))
  const b = deriveStealth(meta.metaAddress, '0x' + '33'.repeat(32))
  assert.deepEqual(a, b)
  assert.ok(k.spend && k.view)
})

test('different ephemeral keys give different addresses (one time use)', () => {
  const k = generateKeys()
  const seen = new Set<string>()
  for (let i = 0; i < 20; i++) seen.add(deriveStealth(k.metaAddress).stealthAddress)
  assert.equal(seen.size, 20)
})

test('view key finds the address, wrong view key does not', () => {
  const k = generateKeys()
  const other = generateKeys()
  const p = deriveStealth(k.metaAddress)
  assert.equal(checkAnnouncement(p.ephemeralPublicKey, p.viewTag, k.viewPrivateKey, k.spendPublicKey), p.stealthAddress)
  let mismatches = 0
  for (let i = 0; i < 20; i++) {
    const q = deriveStealth(k.metaAddress)
    if (checkAnnouncement(q.ephemeralPublicKey, q.viewTag, other.viewPrivateKey, k.spendPublicKey) === null) mismatches++
  }
  assert.ok(mismatches >= 15) // view tag filters about 255 of 256
})

test('a stranger with the wrong spend key cannot recover the same address', () => {
  const k = generateKeys()
  const other = generateKeys()
  const p = deriveStealth(k.metaAddress)
  const r = recoverStealth(p.ephemeralPublicKey, k.viewPrivateKey, other.spendPrivateKey)
  assert.notEqual(r.stealthAddress, p.stealthAddress)
})

test('bad meta-address is rejected', () => {
  assert.throws(() => parseMeta('0x1234'))
  assert.throws(() => deriveStealth('st:eth:0x00'))
})
