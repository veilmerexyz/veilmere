// Pay link flow on a Hardhat fork of BNB Smart Chain mainnet, against the live announcer bytecode:
// create link, parse it, pay BNB and an ERC-20, scan with the view key, sweep both.
import { readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, custom, defineChain, parseEther, type Hex } from 'viem'
import { network } from 'hardhat'
import { buildPayLink, parsePayHash } from '../core/paylink.ts'
import { generateKeys, recoverStealth } from '../core/stealth.ts'
import { ANNOUNCER, erc20Abi, logsFromClient, scanAnnouncements, sendToStealth, sweep } from '../core/shield.ts'

const { provider } = await network.connect({ override: { forking: { url: process.env.FORK_URL ?? readFileSync('.env', 'utf8').match(/^BSC_LOGS_RPC_URL=(\S+)/m)?.[1] ?? 'https://bsc-dataseed.bnbchain.org' } } } as never)
const chain = defineChain({ id: 31337, name: 'fork', nativeCurrency: { name: 'E', symbol: 'BNB', decimals: 18 }, rpcUrls: { default: { http: ['http://x'] } } })
const transport = custom(provider)
const pub = createPublicClient({ chain, transport, cacheTime: 0 })
const [a0, a1] = (await provider.request({ method: 'eth_accounts' })) as Hex[]
const sender = createWalletClient({ account: a0, chain, transport })
const funder = createWalletClient({ account: a1, chain, transport })
const ok = (name: string, v: boolean) => {
  console.log(v ? 'PASS' : 'FAIL', name)
  if (!v) process.exitCode = 1
}
ok('announcer present on fork', ((await pub.getCode({ address: ANNOUNCER }))!.length - 2) / 2 === 709)

// ERC-20 for the test, deployed on the fork only
const art = JSON.parse(readFileSync('artifacts/contracts/MockToken.sol/MockToken.json', 'utf8')) as { abi: never; bytecode: Hex }
const token = (await pub.waitForTransactionReceipt({ hash: await sender.deployContract({ abi: art.abi, bytecode: art.bytecode, args: [] }) })).contractAddress as Hex
const mintAbi = [{ type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] }] as const
await pub.waitForTransactionReceipt({ hash: await sender.writeContract({ address: token, abi: mintAbi, functionName: 'mint', args: [a0, parseEther('100')] }) })

// 1. recipient creates a link, 2. payer opens it
const keys = generateKeys()
const url = buildPayLink('https://veilmere.xyz', { meta: keys.metaAddress, label: 'Test' })
const link = parsePayHash(new URL(url).hash)!
ok('pay link parses back to the same meta-address', link.meta === keys.metaAddress)
const from = await pub.getBlockNumber()
const eth = await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: link.meta, token: null, amount: parseEther('1') })
const tok = await sendToStealth({ publicClient: pub, walletClient: sender as never, meta: link.meta, token, amount: parseEther('25') })

// 3. recipient scans
const found = await scanAnnouncements({ logs: logsFromClient(pub), fromBlock: from, toBlock: await pub.getBlockNumber(), viewPrivateKey: keys.viewPrivateKey, spendPublicKey: keys.spendPublicKey })
ok('scan finds both payments', found.length === 2)
ok('found addresses match what was paid', [eth.stealthAddress, tok.stealthAddress].every((a) => found.some((f) => f.stealthAddress === a)))
ok('payer wallet never appears as the recipient', found.every((f) => f.stealthAddress.toLowerCase() !== a0.toLowerCase()))

// 4. sweep both; gas for the ERC-20 address comes from a different wallet
const dest = '0x000000000000000000000000000000000000dEaD'
for (const f of found) {
  const rec = recoverStealth(f.ephemeralPublicKey, keys.viewPrivateKey, keys.spendPrivateKey)
  if (f.token) await pub.waitForTransactionReceipt({ hash: await funder.sendTransaction({ to: f.stealthAddress as Hex, value: parseEther('0.01') }) })
  await sweep({ publicClient: pub, transport, chain, stealthPrivateKey: rec.stealthPrivateKey, to: dest, token: f.token })
}
ok('BNB reached the destination', (await pub.getBalance({ address: dest })) > parseEther('0.99'))
ok('ERC-20 reached the destination', (await pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [dest] })) === parseEther('25'))

// Output captured for the "How a pay link works" panel. Values are from this fork run, not from mainnet.
writeFileSync('src/forkrun.json', JSON.stringify({
  note: 'From a Hardhat fork of BNB Smart Chain mainnet, live announcer bytecode',
  link: url.replace('https://veilmere.xyz', 'veilmere.xyz').slice(0, 40) + '...',
  stealthAddress: eth.stealthAddress,
  ephemeralPublicKey: eth.ephemeralPublicKey,
  viewTag: eth.viewTag,
  transferHash: eth.transferHash,
  announceHash: eth.announceHash,
  announcer: ANNOUNCER,
  found: found.length,
  foundAddress: found.find((f) => !f.token)?.stealthAddress,
  foundBlock: found.find((f) => !f.token)?.block,
  swept: '1 BNB minus gas to ' + dest,
}, null, 2) + '\n')
