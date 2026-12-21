import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEther, parseUnits } from 'viem'
import { buildPortfolio } from '../core/portfolio.ts'
import type { Owned } from '../core/account.ts'

const f = (a: string) => ({ stealthAddress: a, ephemeralPublicKey: '0x', block: 1, tx: '0x' + a, token: null, announced: 0n })
const T = '0x00000000000000000000000000000000000000aa'
const rows: Owned[] = [
  { found: f('0x1'), holdings: [{ token: null, symbol: 'ETH', decimals: 18, balance: parseEther('1') }, { token: T, symbol: 'SPY', decimals: 18, balance: parseEther('2') }] },
  { found: f('0x2'), holdings: [{ token: T, symbol: 'SPY', decimals: 18, balance: parseEther('3') }] },
  { found: f('0x3'), holdings: [{ token: null, symbol: 'ETH', decimals: 18, balance: 0n }] },
  { found: f('0x4'), holdings: [{ token: '0x00000000000000000000000000000000000000bb', symbol: 'USDG', decimals: 6, balance: parseUnits('50', 6) }] },
]

test('portfolio: totals per asset and address, no number without a price', () => {
  const p = buildPortfolio(rows, { [T]: 100 })
  const spy = p.assets.find((a) => a.symbol === 'SPY')!
  assert.equal(spy.balance, parseEther('5'))
  assert.equal(spy.addresses, 2)
  assert.equal(spy.valueUsd, 500)
  assert.equal(p.assets.find((a) => a.symbol === 'ETH')!.valueUsd, null, 'ETH has no price source')
  assert.equal(p.totalUsd, 500, 'unpriced assets are left out of the total')
  assert.deepEqual(p.unpricedAssets.sort(), ['ETH', 'USDG'])
  assert.equal(p.addresses.length, 3, 'the empty address is skipped')
  assert.equal(p.addresses[0].address, '0x2')
  assert.equal(p.addresses.find((a) => a.address === '0x1')!.unpriced, 1)
  assert.equal(buildPortfolio(rows, {}).totalUsd, null, 'no prices at all gives no total')
})
