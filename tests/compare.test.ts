import test from 'node:test'
import assert from 'node:assert/strict'
import { compare } from '../core/compare.ts'
import type { RevealResult } from '../core/reveal.ts'

const h = (symbol: string, token: string, balance = '1') => ({ symbol, name: symbol, token, balance, price: 1, valueUsd: 1 })
const base = { type: 'wallet', block: 1, eth: '0', txCount: 1, usdg: '0', weth: '0', stockValueUsd: 0, sources: [], score: { value: 0, max: 100, factors: [] }, coverage: [] } as const
const mk = (address: string, holdings: ReturnType<typeof h>[], from: string | null, links: RevealResult['links'] = []): RevealResult =>
  ({ ...base, address, holdings, firstSource: from ? { token: '0xt', block: 1, tx: '0x', from, kind: 'wallet', label: null } : null, links }) as RevealResult

test('shared and separate tokens, same first source, shared links', () => {
  const a = mk('0xA', [h('TSLA', '0x1', '5'), h('AAPL', '0x2')], '0xSRC', [{ address: '0xK', label: 'Gateway', relation: 'sent' }])
  const b = mk('0xB', [h('TSLA', '0x1', '9'), h('NVDA', '0x3')], '0xsrc', [{ address: '0xk', label: 'Gateway', relation: 'received' }])
  const c = compare(a, b)
  assert.deepEqual(c.sharedTokens, [{ symbol: 'TSLA', a: '5', b: '9' }])
  assert.deepEqual(c.onlyA, ['AAPL'])
  assert.deepEqual(c.onlyB, ['NVDA'])
  assert.equal(c.sameFirstSource?.from, '0xSRC')
  assert.equal(c.sharedLinks.length, 1)
  assert.equal(c.directLink, false)
})
test('nothing in common', () => {
  const c = compare(mk('0xA', [h('A', '0x1')], null), mk('0xB', [h('B', '0x2')], '0xS'))
  assert.equal(c.sharedTokens.length, 0)
  assert.equal(c.sameFirstSource, null)
})
