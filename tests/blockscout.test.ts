import test from 'node:test'
import assert from 'node:assert/strict'
import { erc20Balances, bs, BlockscoutUnavailable } from '../core/blockscout.ts'
import { setBlockscoutKey } from '../core/config.ts'

const fake = (status: number, body: unknown, seen?: { url?: string; auth?: string }) =>
  (async (url: string, init?: RequestInit) => {
    if (seen) {
      seen.url = url
      seen.auth = (init?.headers as Record<string, string>).authorization
    }
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch

test('no key: refuses without calling the network', async () => {
  setBlockscoutKey(undefined)
  await assert.rejects(bs('/x', fake(200, {})), BlockscoutUnavailable)
})

test('key goes in a bearer header to the PRO route, ERC-20 only, zero balances dropped', async () => {
  setBlockscoutKey('proapi_TESTKEY')
  const seen: { url?: string; auth?: string } = {}
  const body = {
    items: [
      { token: { address_hash: '0xAAA', symbol: 'AAA', name: 'Aaa', decimals: '6', type: 'ERC-20', exchange_rate: '1.5' }, value: '2500000' },
      { token: { address_hash: '0xBBB', symbol: 'BBB', decimals: '18', type: 'ERC-721' }, value: '1' },
      { token: { address_hash: '0xCCC', symbol: 'CCC', decimals: '18', type: 'ERC-20' }, value: '0' },
    ],
    next_page_params: { x: 1 },
  }
  const r = await erc20Balances('0xabc', fake(200, body, seen))
  assert.equal(seen.auth, 'Bearer proapi_TESTKEY')
  assert.equal(seen.url, 'https://api.blockscout.com/4663/api/v2/addresses/0xabc/tokens?type=ERC-20')
  assert.deepEqual(r, { tokens: [{ token: '0xAAA', symbol: 'AAA', name: 'Aaa', decimals: 6, balance: '2.5', priceUsd: 1.5 }], more: true })
  setBlockscoutKey(undefined)
})

test('403 becomes BlockscoutUnavailable', async () => {
  setBlockscoutKey('k')
  await assert.rejects(bs('/x', fake(403, {})), BlockscoutUnavailable)
  setBlockscoutKey(undefined)
})
