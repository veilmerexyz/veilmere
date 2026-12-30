import test from 'node:test'
import assert from 'node:assert/strict'
import { diffSnap } from '../core/watchdiff.ts'

test('detects bought, sold and new tokens, ignores equal balances', () => {
  const c = diffSnap({ TSLA: 5, AAPL: 2, MSFT: 1 }, { TSLA: 6, MSFT: 1, NVDA: 3 })
  assert.deepEqual(c, [{ symbol: 'AAPL', from: 2, to: 0 }, { symbol: 'NVDA', from: 0, to: 3 }, { symbol: 'TSLA', from: 5, to: 6 }])
  assert.deepEqual(diffSnap({}, {}), [])
})
