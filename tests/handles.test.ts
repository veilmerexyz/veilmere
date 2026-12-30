import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { makeNonce } from '../core/access.ts'
import { claim, claimAllowed, claimMessage, cleanLabel, handleOf, handleProblem, HandleError, MemoryKV, normalizeHandle, publicView, resolveHandle } from '../core/handles.ts'
import { generateKeys } from '../core/stealth.ts'

const SECRET = 'test-secret-not-real'

test('handle validation', () => {
  assert.equal(handleProblem('alice'), null)
  assert.equal(handleProblem('a_b-9'), null)
  assert.ok(handleProblem('ab'))
  assert.ok(handleProblem('a'.repeat(25)))
  assert.ok(handleProblem('Alice'))
  assert.ok(handleProblem('al ice'))
  assert.ok(handleProblem('-alice'))
  assert.ok(handleProblem('alice_'))
  assert.ok(handleProblem('admin'))
  assert.ok(handleProblem('veilmere'))
  assert.ok(handleProblem('my-veilmere-shop'))
  assert.equal(normalizeHandle(' @Alice '), 'alice')
  assert.equal(normalizeHandle('＠Bob'), 'bob')
  assert.equal(cleanLabel('  <b>Hi</b> \n'), 'bHi/b')
  assert.equal(cleanLabel('   '), null)
})

async function signedClaim(kv: MemoryKV, p: { key?: `0x${string}`; handle: string; meta?: string; label?: string; now?: number; nonceAt?: number; tamper?: boolean }) {
  const acc = privateKeyToAccount(p.key ?? generatePrivateKey())
  const meta = p.meta ?? generateKeys().metaAddress
  const now = p.now ?? Date.now()
  const nonce = await makeNonce(SECRET, p.nonceAt ?? now)
  const label = cleanLabel(p.label)
  const signature = await acc.signMessage({ message: claimMessage({ handle: normalizeHandle(p.handle), meta, label, signer: acc.address, nonce }) })
  return { acc, meta, run: () => claim({ secret: SECRET, kv, handle: p.handle, meta: p.tamper ? generateKeys().metaAddress : meta, label: p.label, signer: acc.address, nonce, signature, now }) }
}

test('claim, resolve, and the public view hides the signer', async () => {
  const kv = new MemoryKV()
  const c = await signedClaim(kv, { handle: 'Alice', label: 'Alice shop' })
  const rec = await c.run()
  assert.equal(rec.handle, 'alice')
  const got = await resolveHandle(kv, '@alice')
  assert.equal(got?.meta, c.meta)
  assert.equal(got?.signer, c.acc.address)
  assert.equal('signer' in publicView(got!), false)
  assert.equal((await handleOf(kv, c.acc.address))?.handle, 'alice')
})

test('a changed field breaks the signature', async () => {
  const kv = new MemoryKV()
  const c = await signedClaim(kv, { handle: 'bob', tamper: true })
  await assert.rejects(c.run(), (e: unknown) => e instanceof HandleError && e.status === 401)
  assert.equal(await resolveHandle(kv, 'bob'), null)
})

test('a taken handle cannot be claimed by another wallet', async () => {
  const kv = new MemoryKV()
  await (await signedClaim(kv, { handle: 'carol' })).run()
  await assert.rejects((await signedClaim(kv, { handle: 'carol' })).run(), (e: unknown) => e instanceof HandleError && e.status === 409)
})

test('only the signer changes the meta-address; others are refused', async () => {
  const kv = new MemoryKV()
  const key = generatePrivateKey()
  const first = await (await signedClaim(kv, { key, handle: 'dave' })).run()
  const newMeta = generateKeys().metaAddress
  const updated = await (await signedClaim(kv, { key, handle: 'dave', meta: newMeta, now: Date.now() + 1000 })).run()
  assert.equal(updated.meta, newMeta)
  assert.equal(updated.claimedAt, first.claimedAt)
  await assert.rejects((await signedClaim(kv, { handle: 'dave', meta: generateKeys().metaAddress })).run(), (e: unknown) => e instanceof HandleError && e.status === 409)
  assert.equal((await resolveHandle(kv, 'dave'))?.meta, newMeta)
})

test('one handle per wallet, expired nonce and bad meta are refused', async () => {
  const kv = new MemoryKV()
  const key = generatePrivateKey()
  await (await signedClaim(kv, { key, handle: 'erin' })).run()
  await assert.rejects((await signedClaim(kv, { key, handle: 'erin2' })).run(), (e: unknown) => e instanceof HandleError && e.status === 409)
  await assert.rejects((await signedClaim(kv, { handle: 'frank', nonceAt: Date.now() - 10 * 60_000 })).run(), (e: unknown) => e instanceof HandleError && e.status === 401)
  const bad = await signedClaim(kv, { handle: 'gina', meta: 'st:eth:0x1234' })
  await assert.rejects(bad.run(), (e: unknown) => e instanceof HandleError && e.status === 400)
})

test('claim rate limit per connection', () => {
  const t = Date.now()
  for (let i = 0; i < 6; i++) assert.equal(claimAllowed('1.2.3.4', t), true)
  assert.equal(claimAllowed('1.2.3.4', t), false)
  assert.equal(claimAllowed('1.2.3.4', t + 3_700_000), true)
})
