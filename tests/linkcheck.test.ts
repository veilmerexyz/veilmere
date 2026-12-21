import test from 'node:test'
import assert from 'node:assert/strict'
import { linkCheck } from '../core/linkcheck.ts'
import { checkDestination, looksLike } from '../core/poison.ts'
import type { RevealResult } from '../core/reveal.ts'

const rv = (address: string, over: Partial<RevealResult> = {}): RevealResult => ({
  address, type: 'wallet', block: 1, eth: '0', txCount: 1, holdings: [], usdg: '0', weth: '0', stockValueUsd: 0,
  firstSource: { token: 'ETH', block: 1, tx: '0x', from: '0xsrc', kind: 'wallet', label: null }, sources: [], links: [],
  score: { value: 20, max: 100, factors: [] }, otherTokens: [], coverage: [], ...over,
})

test('link check: low, medium and high with reasons', () => {
  const low = linkCheck({ payer: '0xa', payerReveal: rv('0xa') })
  assert.equal(low.level, 'low')
  assert.equal(low.alternatives.length, 1)
  assert.equal(linkCheck({ payer: '0xa', payerReveal: rv('0xa', { score: { value: 73, max: 100, factors: [] } }) }).level, 'medium')
  assert.equal(linkCheck({ payer: '0xa', payerReveal: null }).level, 'medium')
  assert.equal(linkCheck({ payer: '0xa', payerReveal: rv('0xa'), priorSendsToRecipient: 2 }).level, 'medium')
  const same = linkCheck({ payer: '0xa', payerReveal: rv('0xa'), recipientMain: rv('0xb') })
  assert.equal(same.level, 'high', 'same first source')
  assert.match(same.reasons.join(' '), /first funded/)
  const direct = linkCheck({ payer: '0xa', payerReveal: rv('0xa', { firstSource: null, links: [{ address: '0xb', label: 'x', relation: 'sent' }] }), recipientMain: rv('0xb', { firstSource: null }) })
  assert.equal(direct.level, 'high')
  assert.ok(direct.alternatives.length === 2 && direct.limits.length === 3)
})

test('poisoning: lookalike and zero-value sender', () => {
  const real = '0xAbCd1234567890abcdef1234567890abcdefA1B2'
  const fake = '0xabcd9999999999999999999999999999999999A1B2'.slice(0, 2) + 'abcd' + '9'.repeat(32) + 'a1b2'
  assert.equal(fake.length, 42)
  assert.ok(looksLike(real, fake))
  assert.ok(!looksLike(real, real))
  assert.ok(!looksLike(real, '0x1111' + '2'.repeat(32) + '3333'))
  const w = checkDestination(fake, [{ value: real, why: 'sent' }])
  assert.equal(w.length, 1)
  assert.equal(w[0].kind, 'lookalike')
  const z = checkDestination(fake, [{ value: fake, why: 'zero-in' }])
  assert.equal(z[0].kind, 'zero-in')
  assert.deepEqual(checkDestination(real, [{ value: real, why: 'sent' }]), [], 'the exact address is fine')
})
