import test from 'node:test'
import assert from 'node:assert/strict'
import { concentration } from '../core/concentration.ts'

test('top shares and index', () => {
  const c = concentration([
    { share: 50, label: 'Pool' },
    { share: 30, label: null },
    { share: 20, label: null },
  ])!
  assert.equal(c.top1, 50)
  assert.equal(c.top10, 100)
  assert.equal(c.top10Unlabeled, 50)
  assert.equal(c.hhi, 2500 + 900 + 400)
})
test('no share data gives null', () => {
  assert.equal(concentration([{ share: null, label: null }]), null)
  assert.equal(concentration([]), null)
})
