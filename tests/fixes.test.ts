import test from 'node:test'
import assert from 'node:assert/strict'
import { fixesFor } from '../core/fixes.ts'

test('every factor the score can emit has a fix, sorted by points', () => {
  const labels = ['Stock token holdings readable', 'Several positions visible', 'Position size visible', 'First source is a wallet', 'First source is a known entity', 'First source is a contract', 'First source is a mint', 'Linked to a labeled address', 'Long activity trail', 'Activity trail']
  const f = fixesFor(labels.map((label, i) => ({ label, points: i + 1, evidence: '' })))
  assert.equal(f.length, labels.length)
  assert.ok(f[0].points >= f[1].points)
  assert.ok(f.every((x) => x.step.length > 20 && x.limit.length > 10))
  assert.deepEqual(fixesFor([{ label: 'Unknown', points: 3, evidence: '' }]), [])
})
