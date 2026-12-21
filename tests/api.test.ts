import test from 'node:test'
import assert from 'node:assert/strict'
import { handleApi, API_VERSION } from '../core/handler.ts'
import { MemoryKV } from '../core/handles.ts'

const env = { SERVER_SECRET: 'test-secret-not-real', HANDLES: new MemoryKV() }
const call = (path: string, init?: RequestInit) => handleApi(new Request(`http://x${path}`, init), env)

test('health answers without touching the chain and carries the API version', async () => {
  const r = await call('/health')
  assert.equal(r?.status, 200)
  assert.equal(r?.headers.get('x-veilmere-api'), API_VERSION)
  assert.deepEqual(await r?.json(), { ok: true, version: API_VERSION })
})

test('non API paths fall through to the site', async () => {
  assert.equal(await call('/reveal'), null)
  assert.equal(await call('/docs'), null)
})

test('oversized bodies are refused before parsing', async () => {
  const r = await call('/handle/claim', { method: 'POST', headers: { 'content-length': '999999' }, body: '{}' })
  assert.equal(r?.status, 413)
  assert.equal(((await r?.json()) as { error: string }).error, 'too_large')
})

test('bad addresses get a structured 400', async () => {
  const r = await call('/reveal/0x1234')
  assert.equal(r?.status, 400)
  const j = (await r?.json()) as { error: string; message: string }
  assert.equal(j.error, 'bad_request')
  assert.ok(j.message.length > 0)
})

test('handle availability and reserved names', async () => {
  const free = (await (await call('/handle/check/someone'))?.json()) as { available: boolean }
  assert.equal(free.available, true)
  const res = (await (await call('/handle/check/admin'))?.json()) as { available: boolean; reason: string }
  assert.equal(res.available, false)
  assert.equal((await call('/handle/nobodyhere'))?.status, 404)
})

test('methods are checked', async () => {
  assert.equal((await call('/handle/claim'))?.status, 405)
  assert.equal((await call('/stats', { method: 'POST', body: '{}' }))?.status, 405)
})
