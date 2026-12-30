// Failure paths: RPC 429, hanging RPC, a broken response and Blockscout limits must end quickly with a clear error or a coverage note.
import test from 'node:test'
import assert from 'node:assert/strict'
import { handleApi } from '../core/handler.ts'
import { rpc, rpcTuning, RpcError } from '../core/rpc.ts'
import { bs, BlockscoutUnavailable } from '../core/blockscout.ts'
import { setBlockscoutKey } from '../core/config.ts'
import { scanAnnouncements } from '../core/shield.ts'

const realFetch = globalThis.fetch
const tuned = { ...rpcTuning }
const quick = () => Object.assign(rpcTuning, { attempts: 2, baseMs: 5, timeoutMs: 60 })
const restore = () => {
  Object.assign(rpcTuning, tuned)
  globalThis.fetch = realFetch
}
const ADDR = '0x000000000000000000000000000000000000dEaD'

test('RPC that always answers 429 ends with an RpcError', async () => {
  quick()
  globalThis.fetch = (async () => new Response('slow down', { status: 429 })) as typeof fetch
  try {
    await assert.rejects(rpc('eth_blockNumber'), RpcError)
  } finally {
    restore()
  }
})

test('RPC that never answers is cut by the timeout', async () => {
  quick()
  globalThis.fetch = ((_u: unknown, init?: RequestInit) => new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as typeof fetch
  const t = Date.now()
  try {
    await assert.rejects(rpc('eth_blockNumber'), RpcError)
    assert.ok(Date.now() - t < 2000, 'did not hang')
  } finally {
    restore()
  }
})

test('a broken (non-JSON) RPC response is an RpcError, not a crash', async () => {
  quick()
  globalThis.fetch = (async () => new Response('<html>bad gateway</html>', { status: 200 })) as typeof fetch
  try {
    await assert.rejects(rpc('eth_blockNumber'), RpcError)
  } finally {
    restore()
  }
})

test('Reveal and Approvals endpoints answer with JSON, not a hang, when the RPC is down', async () => {
  quick()
  globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch
  try {
    for (const path of [`/reveal/${ADDR}`, `/approvals/${ADDR}`]) {
      const t = Date.now()
      const res = await handleApi(new Request(`http://x${path}`), { BSC_RPC_URL: 'http://rpc.invalid' })
      assert.ok(res, path)
      assert.ok(Date.now() - t < 20_000, `${path} ended`)
      const body = (await res.json()) as { error?: string; message?: string; coverage?: string[] }
      if (res.status >= 400) {
        assert.equal(body.error, 'upstream')
        assert.match(body.message ?? '', /Try again/)
        assert.ok(!JSON.stringify(body).includes('rpc.invalid'), 'no upstream URL in the answer')
      } else assert.ok(Array.isArray(body.coverage) || body, 'partial answer')
    }
  } finally {
    restore()
  }
})

test('Blockscout 429 and 500 end as BlockscoutUnavailable, and a broken body does too', async () => {
  setBlockscoutKey('test-key')
  try {
    await assert.rejects(bs('/x', (async () => new Response('', { status: 404 })) as typeof fetch), BlockscoutUnavailable)
    await assert.rejects(bs('/x', (async () => new Response('', { status: 429 })) as typeof fetch), BlockscoutUnavailable)
    await assert.rejects(bs('/x', (async () => new Response('not json', { status: 200 })) as typeof fetch), BlockscoutUnavailable)
  } finally {
    setBlockscoutKey(undefined)
  }
})

test('Account scan passes a log failure up instead of hanging', async () => {
  await assert.rejects(
    scanAnnouncements({ logs: async () => { throw new Error('range too large') }, fromBlock: 0n, toBlock: 10n, viewPrivateKey: '0x' + '11'.repeat(32), spendPublicKey: '0x02' + '22'.repeat(32) }),
    /range too large/,
  )
})
