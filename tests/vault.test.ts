import test from 'node:test'
import assert from 'node:assert/strict'
import { combineShares, recoverKeys, splitKeys, splitSecret } from '../core/vault.ts'
import { generateKeys } from '../core/stealth.ts'

test('3 of 5: any three restore the keys, two do not, wrong sets are refused', async () => {
  const keys = generateKeys()
  const s = await splitKeys(keys, 5, 3)
  assert.equal(s.length, 5)
  for (const pick of [[0, 1, 2], [4, 2, 0], [1, 3, 4], [0, 1, 2, 3, 4]]) assert.deepEqual(await recoverKeys(pick.map((i) => s[i])), keys)
  await assert.rejects(recoverKeys([s[0], s[1]]), /Need 3/)
  await assert.rejects(recoverKeys([s[0], s[0], s[1]]), /Need 3 different/)
  const other = await splitKeys(generateKeys(), 5, 3)
  await assert.rejects(recoverKeys([s[0], s[1], other[2]]), /different sets/)
  const bad = s[2].slice(0, -3) + (s[2].endsWith('AAA') ? 'BBB' : 'AAA')
  await assert.rejects(recoverKeys([s[0], s[1], bad]), /do not match|damaged/)
  await assert.rejects(recoverKeys(['hello']), /Not a Veilmere share/)
})

test('share data does not contain the secret and two shares of a 2 of 3 set are enough', async () => {
  const secret = new TextEncoder().encode('correct horse battery staple')
  const s = await splitSecret(secret, 3, 2)
  assert.deepEqual(await combineShares([s[2], s[0]]), secret)
  assert.ok(!s.join('').includes('correct'))
  await assert.rejects(splitSecret(secret, 3, 1), /threshold/)
  await assert.rejects(splitSecret(secret, 11, 3), /2 to 10/)
})
