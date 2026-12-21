// End to end on an in-process EVM (Hardhat). The announcer and registry bytecode is the
// canonical runtime code read from Robinhood Chain mainnet (tests/fixtures), installed locally.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { generateAccount } from './helpers.ts'
import { network } from 'hardhat'
import { generateKeys } from '../core/stealth.ts'
import { ANNOUNCER, REGISTRY, erc20Abi, logsFromClient, sendToStealth } from '../core/shield.ts'

const code = (f: string) => (JSON.parse(readFileSync(`tests/fixtures/${f}`, 'utf8')) as { result: Hex }).result
const art = JSON.parse(readFileSync('artifacts/contracts/MockToken.sol/MockToken.json', 'utf8')) as { abi: never; bytecode: Hex }

const { provider } = await network.connect()
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://localhost'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const accounts = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const sender = createWalletClient({ account: accounts[0], chain, transport })
const rich = createWalletClient({ account: accounts[1], chain, transport })
await provider.request({ method: 'hardhat_setCode', params: [ANNOUNCER, code('announcer.json')] })
await provider.request({ method: 'hardhat_setCode', params: [REGISTRY, code('registry.json')] })

const deployHash = await sender.deployContract({ abi: art.abi, bytecode: art.bytecode, args: [] })
const token = (await pub.waitForTransactionReceipt({ hash: deployHash })).contractAddress as Hex
const mockAbi = [...erc20Abi, { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] }] as const
await pub.waitForTransactionReceipt({ hash: await sender.writeContract({ address: token, abi: mockAbi, functionName: 'mint', args: [accounts[0], parseEther('1000')] }) })


import { readAccount, scanAccount, sweepAll, totals } from '../core/account.ts'

test('account: three payments, resumable scan, combined balance, sweep all', async () => {
  const keys = generateKeys()
  const other = generateKeys()
  const head0 = await pub.getBlockNumber()
  await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: keys.metaAddress, token: null, amount: parseEther('1') })
  await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: keys.metaAddress, token: null, amount: parseEther('0.5') })
  await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: keys.metaAddress, token, amount: parseEther('7') })
  await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: other.metaAddress, token: null, amount: parseEther('3') }) // someone else's
  const head = await pub.getBlockNumber()

  // a flaky RPC: first call is rate limited, a wide range is refused, then it works
  const real = logsFromClient(pub)
  let calls = 0
  const logs: typeof real = async (a, b) => {
    calls++
    if (calls === 1) throw new Error('HTTP 429 Too Many Requests')
    if (b - a > 100_000n) throw new Error('query exceeds max block range')
    return real(a, b)
  }
  const steps: bigint[] = []
  const first = await scanAccount({ logs, from: head0, head, viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey, chunk: 400_000n, sleep: async () => {}, onProgress: (s) => steps.push(s.cursor) })
  assert.equal(first.found.length, 3)
  assert.ok(first.retries >= 1)
  assert.ok(steps.length >= 1)
  assert.equal(first.cursor, head + 1n)

  // resume from the stored cursor: nothing new, nothing lost
  const again = await scanAccount({ logs: real, from: first.cursor, head, viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey, known: first.found })
  assert.equal(again.found.length, 3)

  const rows = await readAccount(pub, first.found)
  const t = totals(rows)
  assert.equal(t.find((x) => x.token === null)!.balance, parseEther('1.5'))
  assert.equal(t.find((x) => x.symbol === 'MOCK')!.balance, parseEther('7'))

  // fund gas for each ETH one-time address from an unrelated wallet, then sweep all
  for (const r of rows) await pub.waitForTransactionReceipt({ hash: await rich.sendTransaction({ to: r.found.stealthAddress as Hex, value: parseEther('0.01') }) })
  const dest = generateAccount().address
  const out = await sweepAll({ client: pub, transport, chain, keys, rows: await readAccount(pub, first.found), to: dest })
  assert.ok(out.every((o) => o.hash), JSON.stringify(out, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)))
  assert.equal(await pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [dest as Hex] }), parseEther('7'))
  assert.ok((await pub.getBalance({ address: dest as Hex })) > parseEther('1.5'))
  assert.equal(totals(await readAccount(pub, first.found)).find((x) => x.symbol === 'MOCK'), undefined)

  // an address without gas is reported, not funded
  const k2 = generateKeys()
  await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: k2.metaAddress, token, amount: parseEther('1') })
  const f2 = (await scanAccount({ logs: real, from: head, head: await pub.getBlockNumber(), viewPrivateKey: k2.viewPrivateKey, spendPublicKey: k2.spendPublicKey })).found
  const no = await sweepAll({ client: pub, transport, chain, keys: k2, rows: await readAccount(pub, f2), to: dest })
  assert.equal(no.length, 1)
  assert.equal(no[0].hash, undefined)
})
