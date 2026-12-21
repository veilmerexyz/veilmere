// End to end on an in-process EVM (Hardhat). The announcer and registry bytecode is the
// canonical runtime code read from Robinhood Chain mainnet (tests/fixtures), installed locally.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { generateAccount } from './helpers.ts'
import { network } from 'hardhat'
import { recoverStealth, generateKeys } from '../core/stealth.ts'
import { ANNOUNCER, REGISTRY, erc20Abi, lookupMeta, logsFromClient, NeedGas, parseMetadata, registerMeta, buildMetadata, scanAnnouncements, sendToStealth, stealthBalances, sweep } from '../core/shield.ts'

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

test('metadata round trip', () => {
  const md = buildMetadata('0xab', token, 12345n)
  assert.deepEqual(parseMetadata(md), { viewTag: '0xab', token: token.replace(/^0x/, '0x') && parseMetadata(md)!.token, amount: 12345n })
  assert.equal(parseMetadata(buildMetadata('0x01', null, 7n))!.token, null)
})

test('ERC-20: send, scan with view key, sweep to a fresh address', async () => {
  const keys = generateKeys()
  const head0 = await pub.getBlockNumber()
  const sent = await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: keys.metaAddress, token, amount: parseEther('25') })
  // the announcement is on chain, and the token is at the one-time address
  const found = await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: head0, toBlock: await pub.getBlockNumber(), viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey })
  assert.equal(found.length, 1)
  assert.equal(found[0].stealthAddress, sent.stealthAddress)
  assert.equal(found[0].token?.toLowerCase(), token.toLowerCase())
  assert.equal(found[0].announced, parseEther('25'))
  const bal = await stealthBalances(pub, found[0].stealthAddress, [found[0].token])
  assert.equal(bal.find((b) => b.symbol === 'MOCK')!.balance, parseEther('25'))

  // a stranger's view key finds nothing
  const other = generateKeys()
  assert.equal((await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: head0, toBlock: await pub.getBlockNumber(), viewPrivateKey: other.viewPrivateKey, spendPublicKey: other.spendPublicKey })).length, 0)

  // sweep: no gas at the one-time address yet, so it must refuse
  const rec = recoverStealth(found[0].ephemeralPublicKey, keys.viewPrivateKey, keys.spendPrivateKey)
  const dest = generateAccount().address
  await assert.rejects(sweep({ publicClient: pub, transport, chain, stealthPrivateKey: rec.stealthPrivateKey, to: dest, token }), NeedGas)
  // gas comes from a different source than the sender wallet
  await pub.waitForTransactionReceipt({ hash: await rich.sendTransaction({ to: found[0].stealthAddress as Hex, value: parseEther('0.01') }) })
  await sweep({ publicClient: pub, transport, chain, stealthPrivateKey: rec.stealthPrivateKey, to: dest, token })
  assert.equal(await pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [dest as Hex] }), parseEther('25'))
  assert.equal(await pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [found[0].stealthAddress as Hex] }), 0n)
})

test('ETH: send, scan, sweep everything minus gas', async () => {
  const keys = generateKeys()
  const head0 = await pub.getBlockNumber()
  const sent = await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: keys.metaAddress, token: null, amount: parseEther('2') })
  const found = await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: head0, toBlock: await pub.getBlockNumber(), viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey })
  assert.equal(found.length, 1)
  assert.equal(found[0].token, null)
  const rec = recoverStealth(found[0].ephemeralPublicKey, keys.viewPrivateKey, keys.spendPrivateKey)
  assert.equal(rec.stealthAddress, sent.stealthAddress)
  const dest = generateAccount().address
  await sweep({ publicClient: pub, transport, chain, stealthPrivateKey: rec.stealthPrivateKey, to: dest, token: null })
  const got = await pub.getBalance({ address: dest as Hex })
  assert.ok(got > parseEther('1.99') && got < parseEther('2'), `swept ${got}`)
  assert.ok((await pub.getBalance({ address: sent.stealthAddress as Hex })) < parseEther('0.0001')) // dust left from the fee reserve
})

test('registry: register and look up a meta-address', async () => {
  const keys = generateKeys()
  assert.equal(await lookupMeta(pub, accounts[2]), null)
  const who = createWalletClient({ account: accounts[2], chain, transport })
  await pub.waitForTransactionReceipt({ hash: await registerMeta(who as never, keys.metaAddress) })
  assert.equal(await lookupMeta(pub, accounts[2]), keys.metaAddress)
})

test('handle flow: claim, resolve, pay through the handle, scan, sweep', async () => {
  const { privateKeyToAccount, generatePrivateKey } = await import('viem/accounts')
  const { claim, claimMessage, MemoryKV, resolveHandle } = await import('../core/handles.ts')
  const { makeNonce } = await import('../core/access.ts')
  const kv = new MemoryKV()
  const keys = generateKeys()
  const signer = privateKeyToAccount(generatePrivateKey())
  const nonce = await makeNonce('e2e-secret')
  const signature = await signer.signMessage({ message: claimMessage({ handle: 'shop', meta: keys.metaAddress, label: 'Shop', signer: signer.address, nonce }) })
  await claim({ secret: 'e2e-secret', kv, handle: 'shop', meta: keys.metaAddress, label: 'Shop', signer: signer.address, nonce, signature })

  const resolved = await resolveHandle(kv, '@shop') // what /@shop does before paying
  const head0 = await pub.getBlockNumber()
  const sent = await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: resolved!.meta, token: null, amount: parseEther('1') })
  const found = await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: head0, toBlock: await pub.getBlockNumber(), viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey })
  assert.equal(found.length, 1)
  const rec = recoverStealth(found[0].ephemeralPublicKey, keys.viewPrivateKey, keys.spendPrivateKey)
  assert.equal(rec.stealthAddress, sent.stealthAddress)
  assert.notEqual(sent.stealthAddress.toLowerCase(), signer.address.toLowerCase()) // the signer wallet never appears on chain
  const dest = generateAccount().address
  await sweep({ publicClient: pub, transport, chain, stealthPrivateKey: rec.stealthPrivateKey, to: dest, token: null })
  assert.ok((await pub.getBalance({ address: dest as Hex })) > parseEther('0.99'))
})
