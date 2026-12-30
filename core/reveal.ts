import { getAddress, isAddress } from 'viem'
import { LOG_WINDOW, USDC, WBNB } from './config.ts'
import { addrFromTopic, balances, earliestTransfer, topicAddr } from './chain.ts'
import { labelMap, type Label } from './labels.ts'
import { blockNumber, rpc } from './rpc.ts'
import { quotes, baseTokens } from './tokens.ts'
import { firstIncoming, historyEnabled } from './history.ts'
import { blockscoutEnabled, earliestInbound, erc20Balances, type TokenBalance } from './blockscout.ts'

export interface Holding {
  symbol: string
  name: string
  token: string
  balance: string
  price: number | null
  valueUsd: number | null
}
export interface FirstSource {
  token: string
  block: number
  tx: string
  from: string
  kind: 'mint' | 'known' | 'contract' | 'wallet'
  label: string | null
}
export interface Factor {
  label: string
  points: number
  evidence: string
}
export interface RevealResult {
  address: string
  type: 'wallet' | 'contract'
  block: number
  bnb: string
  txCount: number
  holdings: Holding[]
  usdc: string
  wbnb: string
  tokenValueUsd: number
  firstSource: FirstSource | null
  sources: FirstSource[]
  links: { address: string; label: string; relation: string }[]
  score: { value: number; max: 100; factors: Factor[] }
  /** Other ERC-20 tokens. Empty unless a Blockscout key is set on the server. */
  otherTokens: TokenBalance[]
  coverage: string[]
}

const fmt = (v: bigint, dec = 18, dp = 6) => {
  const s = v.toString().padStart(dec + 1, '0')
  const whole = s.slice(0, -dec)
  const frac = s.slice(-dec).slice(0, dp).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole
}

export function parseAddress(a: string): string | null {
  return isAddress(a, { strict: false }) ? getAddress(a.toLowerCase()) : null
}

export async function reveal(input: string, opts: { fast?: boolean; budgetMs?: number } = {}): Promise<RevealResult> {
  const address = parseAddress(input)
  if (!address) throw new BadInput('Not a valid address')
  const [tokens, q, head] = await Promise.all([baseTokens(), quotes(), blockNumber()])
  const labels = labelMap(tokens)

  const [code, ethHex, nonceHex, bals] = await Promise.all([
    rpc<string>('eth_getCode', [address, 'latest']),
    rpc<string>('eth_getBalance', [address, 'latest']),
    rpc<string>('eth_getTransactionCount', [address, 'latest']),
    balances([...tokens, { address: USDC }, { address: WBNB }].map((t) => ({ token: t.address, owner: address }))),
  ])

  const holdings: Holding[] = []
  tokens.forEach((t, i) => {
    const b = bals[i]
    if (!b) return
    const price = q.get(t.address.toLowerCase())?.price ?? null
    const amount = Number(fmt(b, t.decimals, 18))
    holdings.push({
      symbol: t.symbol,
      name: t.name,
      token: t.address,
      balance: fmt(b, t.decimals),
      price,
      valueUsd: price === null ? null : amount * price,
    })
  })
  holdings.sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
  const usdcRaw = bals[tokens.length]
  const wbnbRaw = bals[tokens.length + 1]
  const tokenValueUsd = holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0)

  // Where did the first observed tokens come from? Check the largest holdings plus USDC and WBNB.
  const probe: string[] = opts.fast ? [] : holdings.slice(0, 3).map((h) => h.token)
  if (usdcRaw && !opts.fast) probe.push(USDC)
  if (wbnbRaw && probe.length === 0 && !opts.fast) probe.push(WBNB)
  const sources: FirstSource[] = []
  const coverage: string[] = [
    historyEnabled() ? 'First source: earliest incoming BNB transfer and earliest incoming transfer of the largest token holdings, from an indexed history source.' : blockscoutEnabled() ? 'First source: earliest inbound BNB transfer from Blockscout, plus the earliest inbound transfer of the largest token holdings from chain logs.' : 'Only tokens held now are checked for first source. Native BNB funding is not traced.',
    'Assets read: BNB, USDC, WBNB and major BNB Chain tokens.',
    'Known labels come from a small free list (BNB Chain system contracts and major BNB Chain tokens).',
  ]
  // Chain logs can only be searched end to end on a short chain (tests, forks). On BNB Chain the indexed source is used.
  const canScan = head / LOG_WINDOW <= 40
  if (!historyEnabled() && !canScan) {
    probe.length = 0
    coverage.push('First funding source is not checked: the server has no history source set.')
  }
  let probeFailed = false
  let timedOut = false
  const deadline = Date.now() + (blockscoutEnabled() ? Math.min(opts.budgetMs ?? 18_000, 15_000) : (opts.budgetMs ?? 18_000))
  const wait = () => new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), Math.max(0, deadline - Date.now())))
  const work = async () => {
  for (const token of probe) {
    if (Date.now() > deadline) break
    try {
      let block: number, tx: string, from: string
      if (historyEnabled()) {
        const hit = await firstIncoming(address, token)
        if (!hit) continue
        ;({ block, tx } = hit)
        from = hit.from.toLowerCase()
      } else {
        const log = await earliestTransfer(token, [null, topicAddr(address)], head)
        if (!log) continue
        block = parseInt(log.blockNumber, 16)
        tx = log.transactionHash
        from = addrFromTopic(log.topics[1])
      }
      const lab = labels.get(from)
      let kind: FirstSource['kind'] = 'wallet'
      if (/^0x0+$/.test(from)) kind = 'mint'
      else if (lab) kind = 'known'
      else {
        const c = await rpc<string>('eth_getCode', [from, 'latest'])
        if (c !== '0x') kind = 'contract'
      }
      sources.push({
        token,
        block,
        tx,
        from: getAddress(from),
        kind,
        label: lab?.name ?? null,
      })
    } catch {
      probeFailed = true
    }
  }
  }
  if (historyEnabled() && !opts.fast) {
    try {
      const hit = await firstIncoming(address)
      if (hit) {
        const lab = labels.get(hit.from.toLowerCase())
        const kind: FirstSource['kind'] = lab ? 'known' : (await rpc<string>('eth_getCode', [hit.from, 'latest'])) === '0x' ? 'wallet' : 'contract'
        sources.push({ token: 'BNB', block: hit.block, tx: hit.tx, from: getAddress(hit.from), kind, label: lab?.name ?? null })
      }
    } catch {
      coverage.push('The first BNB source could not be read right now.')
    }
  } else if (blockscoutEnabled()) {
    try {
      const f = await earliestInbound(address)
      if (f) {
        const lab = labels.get(f.from.toLowerCase())
        let kind: FirstSource['kind'] = lab ? 'known' : 'wallet'
        if (!lab) {
          try {
            if ((await rpc<string>('eth_getCode', [f.from, 'latest'])) !== '0x') kind = 'contract'
          } catch {
            /* keep wallet */
          }
        }
        sources.push({ token: 'BNB', block: f.block, tx: f.hash, from: getAddress(f.from), kind, label: lab?.name ?? f.fromLabel })
      }
    } catch {
      coverage.push('Native BNB first source could not be read from Blockscout right now.')
    }
  }
  try {
    await Promise.race([work(), wait()])
  } catch {
    timedOut = true
  }
  if (timedOut) coverage.push('First source lookup stopped at 18 seconds because the RPC was slow. Use a keyed RPC for full lookups.')
  if (probeFailed) coverage.push('Some history lookups hit the RPC limit and were skipped.')
  if (opts.fast) coverage.push('Quick result: holdings and value only. First source and links load next.')
  else if (probe.length < holdings.length) coverage.push(`First source checked for the ${Math.min(3, holdings.length)} largest holdings only.`)
  sources.sort((a, b) => a.block - b.block)
  const firstSource = sources[0] ?? null

  // Links: counterparties of first inbound transfers.
  const links: RevealResult['links'] = []
  const seen = new Set<string>()
  for (const s of sources) {
    const k = s.from.toLowerCase()
    if (seen.has(k) || s.kind === 'mint') continue
    seen.add(k)
    const lab: Label | undefined = labels.get(k)
    links.push({
      address: s.from,
      label: lab?.name ?? (s.kind === 'contract' ? 'Unlabeled contract' : 'Unlabeled wallet'),
      relation: `first inbound ${s.token === 'BNB' ? 'BNB' : (tokens.find((t) => t.address === s.token)?.symbol ?? (s.token === USDC ? 'USDC' : 'WBNB'))} transfer`,
    })
  }

  // Exposure score. Every point maps to a stated observation.
  const factors: Factor[] = []
  const add = (label: string, points: number, evidence: string) => points > 0 && factors.push({ label, points, evidence })
  if (holdings.length) add('Token holdings readable', 20, `${holdings.length} token${holdings.length > 1 ? 's' : ''} held`)
  if (holdings.length >= 3) add('Several positions visible', 10, 'Three or more different tokens')
  if (tokenValueUsd >= 10_000) add('Position size visible', 15, `Token value above $10,000`)
  else if (tokenValueUsd >= 500) add('Position size visible', 8, `Token value above $500`)
  if (firstSource) {
    if (firstSource.kind === 'wallet') add('First source is a wallet', 25, 'Funding traces to one wallet in a single hop')
    else if (firstSource.kind === 'known') add('First source is a known entity', 15, firstSource.label ?? 'Labeled address')
    else if (firstSource.kind === 'contract') add('First source is a contract', 10, 'Unlabeled contract')
    else add('First source is a mint', 5, 'Tokens were minted to this address')
  }
  if (links.some((l) => !l.label.startsWith('Unlabeled'))) add('Linked to a labeled address', 15, 'Counterparty is on the free label list')
  const txCount = parseInt(nonceHex, 16)
  if (txCount >= 20) add('Long activity trail', 10, `${txCount} transactions sent`)
  else if (txCount >= 5) add('Activity trail', 5, `${txCount} transactions sent`)
  let otherTokens: TokenBalance[] = []
  if (blockscoutEnabled()) {
    try {
      const known = new Set([...tokens.map((t) => t.address.toLowerCase()), USDC.toLowerCase(), WBNB.toLowerCase()])
      const got = await erc20Balances(address)
      otherTokens = got.tokens.filter((t) => !known.has(t.token.toLowerCase()))
      if (otherTokens.some((t) => t.priceUsd === null)) coverage.push('Unpriced ERC-20 tokens are shown by contract address. Anyone can create a token with any symbol, so several fake USDC exist. Trust the address, not the name.')
      if (got.more) coverage.push('Other ERC-20 tokens: the 50 with the largest value are listed. This address holds more.')
    } catch {
      coverage.push('Other ERC-20 tokens could not be read from Blockscout right now.')
    }
  } else {
    coverage.push('Other ERC-20 tokens outside the list are not read.')
  }
  const value = Math.min(100, factors.reduce((s, f) => s + f.points, 0))

  return {
    address,
    type: code === '0x' ? 'wallet' : 'contract',
    block: head,
    bnb: fmt(BigInt(ethHex)),
    txCount,
    holdings,
    usdc: fmt(usdcRaw ?? 0n, 6, 2),
    wbnb: fmt(wbnbRaw ?? 0n),
    tokenValueUsd,
    firstSource,
    sources,
    links,
    score: { value, max: 100, factors },
    otherTokens,
    coverage,
  }
}

export class BadInput extends Error {}
