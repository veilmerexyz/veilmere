// Payroll on an in-process EVM: CSV in, several stealth recipients paid in order, each finds its payment.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { network } from 'hardhat'
import { generateKeys } from '../core/stealth.ts'
import { buildPayLink } from '../core/paylink.ts'
import { parsePayrollCsv, runPayroll, summaryCsv, totalsOf } from '../core/payroll.ts'
import { ANNOUNCER, REGISTRY, erc20Abi, logsFromClient, scanAnnouncements } from '../core/shield.ts'

const code = (f: string) => (JSON.parse(readFileSync(`tests/fixtures/${f}`, 'utf8')) as { result: Hex }).result
const art = JSON.parse(readFileSync('artifacts/contracts/MockToken.sol/MockToken.json', 'utf8')) as { abi: never; bytecode: Hex }
const { provider } = await network.connect()
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://localhost'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const accounts = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const payer = createWalletClient({ account: accounts[0], chain, transport })
await provider.request({ method: 'hardhat_setCode', params: [ANNOUNCER, code('announcer.json')] })
await provider.request({ method: 'hardhat_setCode', params: [REGISTRY, code('registry.json')] })
const mockAbi = [...erc20Abi, { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] }] as const

test('parse and validate a payroll CSV', () => {
  const a = generateKeys()
  const csv = [
    'recipient,asset,amount,note',
    `${a.metaAddress},ETH,0.5,"March, week 1"`,
    `${buildPayLink('https://x', { meta: a.metaAddress, asset: 'eth', amount: '2' })},,,`,
    'not-a-recipient,ETH,1,',
    `${a.metaAddress},0x1234,1,`,
    `${a.metaAddress},ETH,0,`,
    '# a comment',
  ].join('\n')
  const { rows } = parsePayrollCsv(csv)
  assert.equal(rows.length, 5)
  assert.deepEqual(rows.map((r) => r.errors.length > 0), [false, false, true, true, true])
  assert.equal(rows[0].note, 'March, week 1')
  assert.equal(rows[1].amount, '2', 'pay link carries its own amount')
  const t = totalsOf(rows)
  assert.deepEqual(t, [{ asset: null, amount: '2.5', rows: 2 }])
})

test('pay several recipients in order, one fails, each recipient finds its payment', async () => {
  const token = (await pub.waitForTransactionReceipt({ hash: await payer.deployContract({ abi: art.abi, bytecode: art.bytecode, args: [] }) })).contractAddress as Hex
  await pub.waitForTransactionReceipt({ hash: await payer.writeContract({ address: token, abi: mockAbi, functionName: 'mint', args: [accounts[0], parseEther('100')] }) })
  const [k1, k2, k3] = [generateKeys(), generateKeys(), generateKeys()]
  const from = await pub.getBlockNumber()
  const csv = [
    `${k1.metaAddress},ETH,1.25,salary`,
    `${k2.metaAddress},${token},10,bonus`,
    `${k3.metaAddress},${accounts[9]},5,not a token`, // an account, not a token: this row must fail
    `${k3.metaAddress},ETH,0.1,`,
  ].join('\n')
  const { rows } = parsePayrollCsv(csv)
  assert.ok(rows.every((r) => r.errors.length === 0))
  const steps: string[] = []
  const res = await runPayroll({ publicClient: pub, walletClient: payer as never, rows, onStep: (r) => steps.push(`${r.line}:${r.status}`) })
  assert.deepEqual(res.map((r) => r.status), ['sent', 'sent', 'failed', 'sent'])
  assert.deepEqual(steps.slice(0, 2), ['1:sending', '1:sent'])

  const head = await pub.getBlockNumber()
  const find = (k: ReturnType<typeof generateKeys>) => scanAnnouncements({ logs: logsFromClient(pub), fromBlock: from, toBlock: head, viewPrivateKey: k.viewPrivateKey, spendPublicKey: k.spendPublicKey })
  const [f1, f2, f3] = [await find(k1), await find(k2), await find(k3)]
  assert.equal(f1.length, 1)
  assert.equal(f1[0].announced, parseEther('1.25'))
  assert.equal(f2[0].token?.toLowerCase(), token.toLowerCase())
  assert.equal(f2[0].announced, parseEther('10'))
  assert.equal(f3.length, 1, 'only the ETH row to the third recipient went through')
  assert.equal(f3[0].announced, parseEther('0.1'))

  const csvOut = summaryCsv(rows, res)
  assert.equal(csvOut.trim().split('\n').length, 5)
  assert.match(csvOut, /failed/)
})

test('a rejection in the wallet skips the remaining rows', async () => {
  const k = generateKeys()
  const { rows } = parsePayrollCsv(`${k.metaAddress},ETH,0.1,\n${k.metaAddress},ETH,0.2,`)
  const rejecting = { ...payer, sendTransaction: async () => { throw new Error('User rejected the request') } }
  const res = await runPayroll({ publicClient: pub, walletClient: Object.assign(Object.create(Object.getPrototypeOf(payer)), payer, rejecting) as never, rows })
  assert.deepEqual(res.map((r) => r.status), ['failed', 'skipped'])
})
