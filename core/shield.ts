// Stealth payments on top of the canonical ERC-5564 announcer and ERC-6538 registry.
// Runs in the browser with any viem client. Private keys never leave the caller.
import {
  createWalletClient,
  getAddress,
  parseAbi,
  parseAbiItem,
  type Account,
  type Chain,
  type Hex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { checkAnnouncement, deriveStealth, META_PREFIX } from './stealth.ts'

export const ANNOUNCER = '0x55649E01B5Df198D18D95b5cc5051630cfD45564' as const
export const REGISTRY = '0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538' as const
export const SCHEME_ID = 1n
export const ETH_PSEUDO = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE' as const
const ETH_SELECTOR = '0xeeeeeeee'
const TRANSFER_SELECTOR = '0xa9059cbb'

export const announcerAbi = parseAbi(['function announce(uint256 schemeId, address stealthAddress, bytes ephemeralPubKey, bytes metadata)'])
export const announcementEvent = parseAbiItem(
  'event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)',
)
export const registryAbi = parseAbi([
  'function registerKeys(uint256 schemeId, bytes stealthMetaAddress)',
  'function stealthMetaAddressOf(address registrant, uint256 schemeId) view returns (bytes)',
])
export const erc20Abi = parseAbi([
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
])

/** metadata = view tag (1) | selector (4) | token (20) | amount (32), as in ERC-5564 section on ERC-20 and ETH. */
/** Optional marker appended after the standard fields when the payment is made by an agent tool. It is public. */
export const AGENT_MARK = '41474e54' // ASCII AGNT
export function buildMetadata(viewTag: string, token: string | null, amount: bigint, agent = false): Hex {
  const tag = viewTag.replace('0x', '').padStart(2, '0')
  const sel = token ? TRANSFER_SELECTOR : ETH_SELECTOR
  const addr = (token ?? ETH_PSEUDO).toLowerCase().replace('0x', '')
  const amt = amount.toString(16).padStart(64, '0')
  return `0x${tag}${sel.slice(2)}${addr}${amt}${agent ? AGENT_MARK : ''}` as Hex
}

export interface ParsedMetadata {
  viewTag: string
  token: string | null // null means ETH
  amount: bigint
  agent?: true
}
export function parseMetadata(meta: string): ParsedMetadata | null {
  const h = meta.replace('0x', '')
  if (h.length < 2) return null
  const viewTag = '0x' + h.slice(0, 2)
  if (h.length < 114) return { viewTag, token: null, amount: 0n }
  const sel = '0x' + h.slice(2, 10)
  const token = getAddress('0x' + h.slice(10, 50))
  const amount = BigInt('0x' + h.slice(50, 114))
  const agent = h.slice(114, 122).toLowerCase() === AGENT_MARK ? ({ agent: true } as const) : {}
  if (sel === ETH_SELECTOR) return { viewTag, token: null, amount, ...agent }
  if (sel === TRANSFER_SELECTOR) return { viewTag, token, amount, ...agent }
  return { viewTag, token: null, amount: 0n }
}

// ---- send -------------------------------------------------------------------------------

export interface SendResult {
  stealthAddress: string
  ephemeralPublicKey: string
  viewTag: string
  transferHash: Hex
  announceHash: Hex
}

/**
 * Two transactions from the sender wallet: 1) the transfer to the one-time address, 2) announce().
 * The announcement lets the recipient find the payment. If step 2 fails the funds are still at
 * the one-time address; the result of step 1 is returned in the error so it can be retried.
 */
export async function sendToStealth(p: {
  publicClient: PublicClient
  walletClient: WalletClient<Transport, Chain | undefined, Account>
  meta: string
  token: string | null
  amount: bigint
  ephemeralPrivateKey?: string
}): Promise<SendResult> {
  if (p.amount <= 0n) throw new Error('Amount must be above zero')
  const pay = deriveStealth(p.meta, p.ephemeralPrivateKey)
  const to = pay.stealthAddress as Hex
  const wc = p.walletClient
  const transferHash = p.token
    ? await wc.writeContract({ address: p.token as Hex, abi: erc20Abi, functionName: 'transfer', args: [to, p.amount], chain: wc.chain })
    : await wc.sendTransaction({ to, value: p.amount, chain: wc.chain })
  const r1 = await p.publicClient.waitForTransactionReceipt({ hash: transferHash })
  if (r1.status !== 'success') throw new Error('Transfer failed on chain')
  const announceHash = await wc.writeContract({
    address: ANNOUNCER,
    abi: announcerAbi,
    functionName: 'announce',
    args: [SCHEME_ID, to, pay.ephemeralPublicKey as Hex, buildMetadata(pay.viewTag, p.token, p.amount)],
    chain: wc.chain,
  })
  const r2 = await p.publicClient.waitForTransactionReceipt({ hash: announceHash })
  if (r2.status !== 'success') throw new Error(`Funds are at ${to} but announce failed. Transfer tx ${transferHash}`)
  return { stealthAddress: to, ephemeralPublicKey: pay.ephemeralPublicKey, viewTag: pay.viewTag, transferHash, announceHash }
}

// ---- receive ----------------------------------------------------------------------------

export interface Found {
  stealthAddress: string
  ephemeralPublicKey: string
  block: number
  tx: string
  token: string | null
  announced: bigint
  agent?: boolean
}

/** Scan announcements in [fromBlock, toBlock] using the viewing key. Range is split into chunks. */
export async function scanAnnouncements(p: {
  logs: (from: bigint, to: bigint) => Promise<{ stealthAddress: string; ephemeralPubKey: string; metadata: string; block: bigint; tx: string }[]>
  fromBlock: bigint
  toBlock: bigint
  viewPrivateKey: string
  spendPublicKey: string
  chunk?: bigint
}): Promise<Found[]> {
  const chunk = p.chunk ?? 2_000_000n
  const out: Found[] = []
  for (let a = p.fromBlock; a <= p.toBlock; a += chunk) {
    const b = a + chunk - 1n > p.toBlock ? p.toBlock : a + chunk - 1n
    for (const l of await p.logs(a, b)) {
      const md = parseMetadata(l.metadata)
      if (!md) continue
      let mine: string | null = null
      try {
        mine = checkAnnouncement(l.ephemeralPubKey, md.viewTag, p.viewPrivateKey, p.spendPublicKey)
      } catch {
        continue // malformed announcement from someone else
      }
      if (!mine || mine.toLowerCase() !== l.stealthAddress.toLowerCase()) continue
      out.push({ stealthAddress: mine, ephemeralPublicKey: l.ephemeralPubKey, block: Number(l.block), tx: l.tx, token: md.token, announced: md.amount, ...(md.agent ? { agent: true } : {}) })
    }
  }
  return out
}

/** Logs through a viem public client (used by tests and by the browser when the RPC allows the range). */
export function logsFromClient(client: PublicClient) {
  return async (from: bigint, to: bigint) => {
    const logs = await client.getLogs({ address: ANNOUNCER, event: announcementEvent, args: { schemeId: SCHEME_ID }, fromBlock: from, toBlock: to })
    return logs.map((l) => ({
      stealthAddress: l.args.stealthAddress as string,
      ephemeralPubKey: l.args.ephemeralPubKey as string,
      metadata: l.args.metadata as string,
      block: l.blockNumber,
      tx: l.transactionHash,
    }))
  }
}

export interface Holding {
  token: string | null
  symbol: string
  balance: bigint
  decimals: number
}
export async function stealthBalances(client: PublicClient, address: string, tokens: (string | null)[]): Promise<Holding[]> {
  const out: Holding[] = []
  const eth = await client.getBalance({ address: address as Hex })
  out.push({ token: null, symbol: 'ETH', balance: eth, decimals: 18 })
  for (const t of [...new Set(tokens.filter((x): x is string => !!x))]) {
    try {
      const [bal, symbol, decimals] = await Promise.all([
        client.readContract({ address: t as Hex, abi: erc20Abi, functionName: 'balanceOf', args: [address as Hex] }),
        client.readContract({ address: t as Hex, abi: erc20Abi, functionName: 'symbol' }),
        client.readContract({ address: t as Hex, abi: erc20Abi, functionName: 'decimals' }),
      ])
      out.push({ token: t, symbol, balance: bal, decimals })
    } catch {
      /* not a standard token */
    }
  }
  return out
}

// ---- sweep ------------------------------------------------------------------------------

export class NeedGas extends Error {
  need: bigint
  have: bigint
  constructor(need: bigint, have: bigint) {
    super('The one-time address has no ETH for gas')
    this.need = need
    this.have = have
  }
}

/**
 * Move funds out of a one-time address. Signs locally with the stealth private key.
 * Gas comes from the one-time address itself. If it holds no ETH, NeedGas is thrown: sending gas
 * from your main wallet would link the two addresses, so top it up from a different source.
 */
export async function sweep(p: {
  publicClient: PublicClient
  transport: Transport
  chain: Chain
  stealthPrivateKey: string
  to: string
  token: string | null
}): Promise<Hex> {
  const account = privateKeyToAccount(p.stealthPrivateKey as Hex)
  const wc = createWalletClient({ account, chain: p.chain, transport: p.transport })
  const ethBal = await p.publicClient.getBalance({ address: account.address })
  const fees = await p.publicClient.estimateFeesPerGas()
  const price = fees.maxFeePerGas ?? fees.gasPrice ?? 0n
  let hash: Hex
  if (!p.token) {
    const gas = 21000n
    const cost = gas * price
    if (ethBal <= cost) throw new NeedGas(cost, ethBal)
    hash = await wc.sendTransaction({ to: p.to as Hex, value: ethBal - cost, gas, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas, gasPrice: fees.maxFeePerGas ? undefined : fees.gasPrice })
  } else {
    const bal = await p.publicClient.readContract({ address: p.token as Hex, abi: erc20Abi, functionName: 'balanceOf', args: [account.address] })
    if (bal === 0n) throw new Error('Nothing to sweep')
    const gas = await p.publicClient.estimateContractGas({ address: p.token as Hex, abi: erc20Abi, functionName: 'transfer', args: [p.to as Hex, bal], account })
    const cost = gas * price
    if (ethBal < cost) throw new NeedGas(cost, ethBal)
    hash = await wc.writeContract({ address: p.token as Hex, abi: erc20Abi, functionName: 'transfer', args: [p.to as Hex, bal], gas })
  }
  const rc = await p.publicClient.waitForTransactionReceipt({ hash })
  if (rc.status !== 'success') throw new Error('Sweep failed on chain')
  return hash
}

// ---- registry (ERC-6538) -----------------------------------------------------------------

/** Meta-address bytes in the registry are the 66 raw bytes (spending key | viewing key). */
export const metaToBytes = (meta: string): Hex => `0x${meta.slice(META_PREFIX.length)}` as Hex
export const bytesToMeta = (b: string): string => META_PREFIX + b.replace('0x', '')

export async function lookupMeta(client: PublicClient, who: string): Promise<string | null> {
  const b = await client.readContract({ address: REGISTRY, abi: registryAbi, functionName: 'stealthMetaAddressOf', args: [who as Hex, SCHEME_ID] })
  return b && b !== '0x' ? bytesToMeta(b) : null
}
export async function registerMeta(wc: WalletClient<Transport, Chain | undefined, Account>, meta: string): Promise<Hex> {
  return wc.writeContract({ address: REGISTRY, abi: registryAbi, functionName: 'registerKeys', args: [SCHEME_ID, metaToBytes(meta)], chain: wc.chain })
}

