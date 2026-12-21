import test from 'node:test'
import assert from 'node:assert/strict'
import { addContact, openBook, payrollLines, removeContact, sealBook } from '../core/contacts.ts'
import { buildPayLink } from '../core/paylink.ts'
import { generateKeys } from '../core/stealth.ts'

test('contacts: add, reject bad input, encrypt and reopen', async () => {
  const a = generateKeys()
  const b = generateKeys()
  let list = addContact([], { label: 'Ana', recipient: a.metaAddress, note: 'design' })
  list = addContact(list, { label: 'Ben', recipient: buildPayLink('https://x', { meta: b.metaAddress, amount: '1' }) })
  assert.equal(list[1].meta, b.metaAddress, 'a pay link is reduced to its meta-address')
  assert.throws(() => addContact(list, { label: 'Ana2', recipient: a.metaAddress }), /already saved/)
  assert.throws(() => addContact(list, { label: 'ana', recipient: generateKeys().metaAddress }), /label exists/)
  assert.throws(() => addContact(list, { label: 'Bad', recipient: '0x1234' }), /meta-address/)
  const sealed = await sealBook(list, 'correct horse')
  assert.ok(!JSON.stringify(sealed).includes(a.metaAddress.slice(6, 30)), 'the sealed file does not contain the address')
  assert.deepEqual(await openBook(sealed, 'correct horse'), list)
  await assert.rejects(openBook(sealed, 'wrong password'), /Wrong password/)
  await assert.rejects(sealBook(list, 'short'), /8 characters/)
  assert.equal(removeContact(list, list[0].id).length, 1)
  assert.match(payrollLines(list, 'ETH', '0.5'), /,ETH,0\.5,Ana/)
})
