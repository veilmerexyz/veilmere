// Approvals on an in-process EVM: scan a flaky RPC, flag risky allowances, revoke them through a wallet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, maxUint256, parseAbi, parseEther, type Hex } from 'viem'
import { network } from 'hardhat'
import { approvalLogsFromClient, readApprovals, revokeRows, scanApprovals } from '../core/approvalScan.ts'

const art = JSON.parse(readFileSync('artifacts/contracts/MockToken.sol/MockToken.json', 'utf8')) as { abi: never; bytecode: Hex }
const { provider } = await network.connect()
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://localhost'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const accounts = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const me = createWalletClient({ account: accounts[0], chain, transport })
const abi = parseAbi(['function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)'])
const deploy = async () => (await pub.waitForTransactionReceipt({ hash: await me.deployContract({ abi: art.abi, bytecode: art.bytecode, args: [] }) })).contractAddress as Hex

test('scan a flaky RPC, flag risk, revoke all risky and keep the safe one', async () => {
  const head0 = await pub.getBlockNumber()
  const [t1, t2] = [await deploy(), await deploy()]
  const known = accounts[5] as Hex // a documented spender
  const stranger = accounts[6] as Hex
  const stranger2 = accounts[7] as Hex
  const grant = (t: Hex, s: Hex, v: bigint) => me.writeContract({ address: t, abi, functionName: 'approve', args: [s, v] })
  await grant(t1, known, 500n) // finite, known: not risky
  await grant(t1, stranger, maxUint256) // unlimited and unknown
  await grant(t2, stranger2, 7n) // finite but unknown
  await grant(t2, stranger, 9n)
  await grant(t2, stranger, 0n) // revoked already: must not be listed
  const head = await pub.getBlockNumber()

  // flaky RPC: first call is rate limited, ranges over 100000 blocks are refused
  const real = approvalLogsFromClient(pub, accounts[0])
  let calls = 0
  const flaky = async (from: bigint, to: bigint) => {
    if (++calls === 1) throw new Error('HTTP 429 Too Many Requests')
    if (to - from + 1n > 100_000n) throw new Error('query exceeds max block range')
    return from > head ? [] : real(from, to > head ? head : to)
  }
  const top = head + 1_000_000n
  const scan = await scanApprovals({ logs: flaky, from: head0, head: top, chunk: 400_000n, sleep: async () => {} })
  assert.equal(scan.cursor, top + 1n)
  assert.ok(scan.retries >= 1)

  const rows = await readApprovals(pub, accounts[0], scan.pairs, { [known.toLowerCase()]: 'Documented spender' })
  assert.equal(rows.length, 3, 'revoked pair is not listed')
  const risky = rows.filter((r) => r.risks.length > 0)
  assert.equal(risky.length, 2) // stranger unlimited on t1, stranger2 on t2
  assert.ok(rows.find((r) => r.spender.toLowerCase() === stranger.toLowerCase() && r.unlimited)!.risks.includes('Unlimited'))
  assert.equal(rows.find((r) => r.spender.toLowerCase() === known.toLowerCase())!.risks.length, 0)

  const steps: string[] = []
  const out = await revokeRows({ walletClient: me as never, publicClient: pub, owner: accounts[0], rows: risky, onStep: (o) => steps.push(o.status) })
  assert.deepEqual(out.map((o) => o.status), ['confirmed', 'confirmed'])
  assert.ok(steps.includes('sending'))
  const after = await readApprovals(pub, accounts[0], scan.pairs, { [known.toLowerCase()]: 'Documented spender' })
  assert.equal(after.length, 1)
  assert.equal(after[0].spender.toLowerCase(), known.toLowerCase())
  assert.equal(await pub.readContract({ address: t1, abi, functionName: 'allowance', args: [accounts[0], known] }), 500n)
})

test('a failing revoke is reported and does not stop the next row', async () => {
  const t = await deploy()
  await me.writeContract({ address: t, abi, functionName: 'approve', args: [accounts[3], parseEther('1')] })
  const notAToken = accounts[9] // an account, not a contract: approve() will do nothing useful
  const out = await revokeRows({ walletClient: me as never, publicClient: pub, owner: accounts[0], rows: [{ token: notAToken, spender: accounts[3] }, { token: t, spender: accounts[3] }] })
  assert.equal(out[0].status, 'failed')
  assert.equal(out[1].status, 'confirmed')
})
