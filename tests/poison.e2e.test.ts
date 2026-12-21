// Counterparty discovery on an in-process EVM: who you sent to, and who sent you a zero-value transfer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { network } from 'hardhat'
import { checkDestination, recentCounterparties } from '../core/poison.ts'
import { erc20Abi } from '../core/shield.ts'

const art = JSON.parse(readFileSync('artifacts/contracts/MockToken.sol/MockToken.json', 'utf8')) as { abi: never; bytecode: Hex }
const { provider } = await network.connect()
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://localhost'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const accounts = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const me = createWalletClient({ account: accounts[0], chain, transport })
const attacker = createWalletClient({ account: accounts[1], chain, transport })
const mint = [{ type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] }] as const

test('finds sent-to and zero-value senders, and flags the zero-value sender as the destination', async () => {
  const from = await pub.getBlockNumber()
  const t = (await pub.waitForTransactionReceipt({ hash: await me.deployContract({ abi: art.abi, bytecode: art.bytecode, args: [] }) })).contractAddress as Hex
  await pub.waitForTransactionReceipt({ hash: await me.writeContract({ address: t, abi: mint, functionName: 'mint', args: [accounts[0], parseEther('10')] }) })
  await pub.waitForTransactionReceipt({ hash: await me.writeContract({ address: t, abi: erc20Abi, functionName: 'transfer', args: [accounts[2], parseEther('1')] }) })
  await pub.waitForTransactionReceipt({ hash: await attacker.writeContract({ address: t, abi: erc20Abi, functionName: 'transfer', args: [accounts[0], 0n] }) })
  const known = await recentCounterparties(pub, accounts[0], from, await pub.getBlockNumber())
  assert.ok(known.some((k) => k.why === 'sent' && k.value === accounts[2].toLowerCase()))
  assert.ok(known.some((k) => k.why === 'zero-in' && k.value === accounts[1].toLowerCase()))
  const w = checkDestination(accounts[1], known)
  assert.equal(w[0].kind, 'zero-in')
  assert.deepEqual(checkDestination(accounts[2], known), [])
})
