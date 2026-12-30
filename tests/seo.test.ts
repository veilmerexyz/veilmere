import test from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../functions/_middleware.ts'

const shell = '<html><head><title>x</title><meta name="description" content="x" /></head><body></body></html>'
const get = (path: string, type = 'text/html') => onRequest({ request: new Request(`https://veilmere.xyz${path}`), env: {} as never, next: async () => new Response(shell, { headers: { 'content-type': type } }) })

test('real pages answer 200 with their own canonical address', async () => {
  for (const p of ['/', '/docs', '/reveal']) {
    const r = await get(p)
    assert.equal(r.status, 200)
    assert.match(await r.text(), new RegExp(`rel="canonical" href="https://veilmere.xyz${p}"`))
  }
})

test('unknown paths answer 404 and ask not to be indexed', async () => {
  const r = await get('/no-such-page')
  assert.equal(r.status, 404)
  assert.match(await r.text(), /noindex/)
})

test('pay pages, token pages, the verification file and plain files are left reachable', async () => {
  for (const p of ['/pay', '/pay/abc', '/@someone', '/token/TSLA', '/google49fac7c628f696bf']) assert.equal((await get(p)).status, 200, p)
  assert.equal((await get('/llms.txt', 'text/plain')).status, 200)
})
