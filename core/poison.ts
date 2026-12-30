// Address poisoning check. Attackers send a zero-value transfer from an address that starts and ends like one you use,
// hoping you copy it from your history. This flags a destination that looks like a known address without being it.
import type { Hex, PublicClient } from 'viem'
import { parseAbiItem } from 'viem'

export interface Known {
  value: string // an address or a meta-address
  why: 'sent' | 'contact' | 'zero-in'
}
export interface PoisonWarning {
  kind: 'lookalike' | 'zero-in'
  dest: string
  other: string
  why: Known['why']
  message: string
}

const body = (s: string) => s.toLowerCase().replace(/^st:eth:/, '').replace(/^0x/, '')
/** Same start and end, different middle. 0x addresses compare 4 and 4 characters, longer meta-addresses 8 and 6. */
export function looksLike(a: string, b: string): boolean {
  const x = body(a)
  const y = body(b)
  if (x === y || x.length !== y.length) return false
  const [p, s] = x.length <= 40 ? [4, 4] : [8, 6]
  return x.slice(0, p) === y.slice(0, p) && x.slice(-s) === y.slice(-s)
}

const WHY: Record<Known['why'], string> = { sent: 'an address you have sent to', contact: 'a saved contact', 'zero-in': 'an address that recently sent you a zero-value transfer' }

export function checkDestination(dest: string, known: Known[]): PoisonWarning[] {
  const out: PoisonWarning[] = []
  for (const k of known) {
    if (body(k.value) === body(dest)) {
      if (k.why === 'zero-in') out.push({ kind: 'zero-in', dest, other: k.value, why: k.why, message: 'This address recently sent you a zero-value transfer. That is how address poisoning works. If you copied it from your history, stop and check it with the recipient.' })
    } else if (looksLike(dest, k.value)) {
      out.push({ kind: 'lookalike', dest, other: k.value, why: k.why, message: `This address starts and ends like ${WHY[k.why]} but is a different address: ${k.value}. Compare every character before you send.` })
    }
  }
  return out
}

const transfer = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)')
/** Counterparties of one wallet in a block range: where it sent tokens, and who sent it zero-value transfers. Needs an RPC that allows a log query without a token address. */
export async function recentCounterparties(client: PublicClient, owner: Hex, from: bigint, to: bigint): Promise<Known[]> {
  const read = async (args: { from: Hex } | { to: Hex }) => {
    const all = []
    for (let a = from; a <= to; a += 10_000n) all.push(...(await client.getLogs({ event: transfer, args, fromBlock: a, toBlock: a + 9_999n > to ? to : a + 9_999n })))
    return all
  }
  const [out, inn] = await Promise.all([read({ from: owner }), read({ to: owner })])
  const sent = new Set(out.map((l) => (l.args.to as string).toLowerCase()))
  const zero = new Set(inn.filter((l) => l.args.value === 0n).map((l) => (l.args.from as string).toLowerCase()))
  return [...[...sent].map((value) => ({ value, why: 'sent' as const })), ...[...zero].map((value) => ({ value, why: 'zero-in' as const }))]
}
