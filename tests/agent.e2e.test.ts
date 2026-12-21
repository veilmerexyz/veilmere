// Agent Receive: the MCP tool derives a one-time address from a public meta-address, the agent pays and announces,
// and the recipient finds the payment with their viewing key, marked as an agent payment.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { network } from 'hardhat'
import { handleMcp } from '../core/mcp.ts'
import { generateKeys } from '../core/stealth.ts'
import { ANNOUNCER, REGISTRY, announcerAbi, logsFromClient, scanAnnouncements } from '../core/shield.ts'
import { buildPayLink } from '../core/paylink.ts'

const code = (f: string) => (JSON.parse(readFileSync(`tests/fixtures/${f}`, 'utf8')) as { result: Hex }).result
const { provider } = await network.connect()
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://localhost'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const accounts = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const agent = createWalletClient({ account: accounts[0], chain, transport })
await provider.request({ method: 'hardhat_setCode', params: [ANNOUNCER, code('announcer.json')] })
await provider.request({ method: 'hardhat_setCode', params: [REGISTRY, code('registry.json')] })

const call = async (name: string, args: Record<string, unknown>) => {
  const res = await handleMcp(new Request('http://x/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), 'http://x', {}, { get: async () => null, put: async () => {} } as never)
  const body = (await res.json()) as { result: { content: { text: string }[]; isError: boolean } }
  return { error: body.result.isError, data: JSON.parse(body.result.content[0].text) as Record<string, string | string[]> }
}

test('tool list names the tool', async () => {
  const res = await handleMcp(new Request('http://x/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), 'http://x', {}, { get: async () => null, put: async () => {} } as never)
  assert.ok(JSON.stringify(await res.json()).includes('create_receive_address'))
})

test('agent pays a one-time address made by the tool and the recipient finds it marked as an agent payment', async () => {
  const keys = generateKeys()
  const from = await pub.getBlockNumber()
  const r = await call('create_receive_address', { recipient: buildPayLink('https://x', { meta: keys.metaAddress }), amount: parseEther('0.4').toString() })
  assert.equal(r.error, false)
  assert.ok(!JSON.stringify(r.data).toLowerCase().includes(keys.viewPrivateKey.slice(2, 20).toLowerCase()), 'no private key in the answer')
  await pub.waitForTransactionReceipt({ hash: await agent.sendTransaction({ to: r.data.stealthAddress as Hex, value: parseEther('0.4') }) })
  await pub.waitForTransactionReceipt({ hash: await agent.writeContract({ address: r.data.announcer as Hex, abi: announcerAbi, functionName: 'announce', args: [BigInt(r.data.schemeId as string), r.data.stealthAddress as Hex, r.data.ephemeralPublicKey as Hex, r.data.metadata as Hex] }) })
  const found = await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: from, toBlock: await pub.getBlockNumber(), viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey })
  assert.equal(found.length, 1)
  assert.equal(found[0].stealthAddress.toLowerCase(), (r.data.stealthAddress as string).toLowerCase())
  assert.equal(found[0].announced, parseEther('0.4'))
  assert.equal(found[0].agent, true)
})

test('bad input is an error result, not a crash', async () => {
  assert.equal((await call('create_receive_address', { recipient: '0x1234', amount: '1' })).error, true)
  assert.equal((await call('create_receive_address', { recipient: generateKeys().metaAddress, amount: '0' })).error, true)
  assert.equal((await call('create_receive_address', { recipient: generateKeys().metaAddress, amount: '5', token: 'nope' })).error, true)
})
