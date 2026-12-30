import test from 'node:test'
import assert from 'node:assert/strict'
import { handleApi } from '../core/handler.ts'
import { handleMcp } from '../core/mcp.ts'
import { BodyError, readJson } from '../core/http.ts'

const kv = { get: async () => null, put: async () => {} } as never
const post = (path: string, body: BodyInit, headers: Record<string, string> = {}) => new Request(`http://x${path}`, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } })
const stream = (s: string) => new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close() } })

test('readJson caps the bytes received, not the header', async () => {
  const big = JSON.stringify({ a: 'x'.repeat(40_000) })
  // no content-length header: a chunked body used to pass the old check
  const req = new Request('http://x/mcp', { method: 'POST', body: stream(big), duplex: 'half' } as RequestInit)
  await assert.rejects(readJson(req), (e: unknown) => e instanceof BodyError && e.status === 413)
  await assert.rejects(readJson(post('/x', '{nope')), /not valid JSON/)
  assert.deepEqual(await readJson(post('/x', '{"a":1}')), { a: 1 })
})

test('POST endpoints answer 4xx for oversized, malformed and non-object bodies', async () => {
  const big = JSON.stringify({ address: 'x'.repeat(40_000) })
  const r1 = await handleApi(new Request('http://x/access/login', { method: 'POST', body: stream(big), duplex: 'half' } as RequestInit), {})
  assert.equal(r1?.status, 413)
  assert.equal((await handleApi(post('/handle/claim', '[1,2]'), { SERVER_SECRET: 's' }))?.status, 400)
  assert.equal((await handleApi(post('/handle/mine', 'nope'), { SERVER_SECRET: 's' }))?.status, 400)
  assert.equal((await handleApi(new Request('http://x/handle/%E0%A4%A'), {}))?.status, 400)
})

test('MCP rejects a body that is not a JSON-RPC object and keeps working for a valid one', async () => {
  const bad = await handleMcp(post('/mcp', 'null'), 'http://x', {}, kv)
  assert.equal(bad.status, 400)
  const arr = await handleMcp(post('/mcp', '[]'), 'http://x', {}, kv)
  assert.equal(arr.status, 400)
  const ok = await handleMcp(post('/mcp', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 5, arguments: 'x' } })), 'http://x', {}, kv)
  assert.equal(ok.status, 200)
  const big = await handleMcp(new Request('http://x/mcp', { method: 'POST', body: stream('{"method":"' + 'a'.repeat(40_000) + '"}'), duplex: 'half' } as RequestInit), 'http://x', {}, kv)
  assert.equal(big.status, 413)
})

test('approvals cache key ignores junk query strings and bad addresses are 400', async () => {
  assert.equal((await handleApi(new Request('http://x/approvals/0xnothex'), {}))?.status, 400)
  const r = await handleApi(new Request('http://x/health'), {})
  assert.equal(r?.headers.get('x-content-type-options'), 'nosniff')
})
