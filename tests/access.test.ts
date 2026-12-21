import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { ACCESS, AccessError, login, loginMessage, makeNonce, makeSession, readSession, tierFor, type Reader } from '../core/access.ts'

const SECRET = 'test-secret-not-real'
const MERE = '0x1111111111111111111111111111111111111111' // fake CA, tests only
const SUPPLY = 1_000_000n * 10n ** 18n
const reader = (balance: bigint): Reader => ({ read: async () => ({ balance, supply: SUPPLY }) })
const pct = (p: number) => (SUPPLY * BigInt(Math.round(p * 1000))) / 100_000n

test('tier thresholds: zero, just under, exactly on, above', () => {
  assert.equal(tierFor(0n, SUPPLY), 'public')
  assert.equal(tierFor(pct(0.05) - 1n, SUPPLY), 'public')
  assert.equal(tierFor(pct(0.05), SUPPLY), 'holder')
  assert.equal(tierFor(pct(0.5) - 1n, SUPPLY), 'holder')
  assert.equal(tierFor(pct(0.5), SUPPLY), 'core')
  assert.equal(tierFor(SUPPLY, SUPPLY), 'core')
  assert.equal(tierFor(5n, 0n), 'public')
})

test('limits grow with tier', () => {
  const L = ACCESS.limits
  assert.ok(L.holder.perMinute === L.public.perMinute * 10)
  assert.ok(L.core.perMinute > L.holder.perMinute)
  assert.ok(L.holder.whaleMinUsd < L.public.whaleMinUsd)
})

async function signed(key = generatePrivateKey(), nonceAt = Date.now()) {
  const acc = privateKeyToAccount(key)
  const nonce = await makeNonce(SECRET, nonceAt)
  const signature = await acc.signMessage({ message: loginMessage(acc.address, nonce) })
  return { acc, nonce, signature }
}

test('valid signature gives the tier of the balance', async () => {
  const { acc, nonce, signature } = await signed()
  const r = await login({ secret: SECRET, mereCa: MERE, address: acc.address, nonce, signature, reader: reader(pct(0.6)) })
  assert.equal(r.tier, 'core')
  const s = await readSession(SECRET, r.token)
  assert.equal(s?.address, acc.address)
  assert.equal(s?.tier, 'core')
})

test('zero balance logs in as public', async () => {
  const { acc, nonce, signature } = await signed()
  const r = await login({ secret: SECRET, mereCa: MERE, address: acc.address, nonce, signature, reader: reader(0n) })
  assert.equal(r.tier, 'public')
})

test('wrong signer, expired nonce, forged nonce and missing CA are refused', async () => {
  const a = await signed()
  const other = privateKeyToAccount(generatePrivateKey())
  await assert.rejects(login({ secret: SECRET, mereCa: MERE, address: other.address, nonce: a.nonce, signature: a.signature, reader: reader(1n) }), /does not match/)
  const old = await signed(undefined, Date.now() - 6 * 60_000)
  await assert.rejects(login({ secret: SECRET, mereCa: MERE, address: old.acc.address, nonce: old.nonce, signature: old.signature, reader: reader(1n) }), /expired/)
  const forged = `${Date.now()}.AAAA`
  const acc = privateKeyToAccount(generatePrivateKey())
  const sig = await acc.signMessage({ message: loginMessage(acc.address, forged) })
  await assert.rejects(login({ secret: SECRET, mereCa: MERE, address: acc.address, nonce: forged, signature: sig, reader: reader(1n) }), /expired/)
  await assert.rejects(login({ secret: SECRET, mereCa: '', address: a.acc.address, nonce: a.nonce, signature: a.signature, reader: reader(1n) }), (e: unknown) => e instanceof AccessError && /MERE is live/.test(e.message))
})

test('sessions: tampered, expired and wrong secret are rejected', async () => {
  const t = await makeSession(SECRET, { address: MERE, tier: 'holder' })
  assert.ok(await readSession(SECRET, t))
  assert.equal(await readSession('other-secret', t), null)
  const [body, mac] = t.split('.')
  const evil = Buffer.from(JSON.stringify({ address: MERE, tier: 'core', exp: Date.now() + 1e9 })).toString('base64url')
  assert.equal(await readSession(SECRET, `${evil}.${mac}`), null)
  assert.ok(body)
  assert.equal(await readSession(SECRET, t, Date.now() + 2 * 3600_000), null)
  assert.equal(await readSession(SECRET, null), null)
})
