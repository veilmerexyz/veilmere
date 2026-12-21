import type { RevealResult } from './reveal.ts'

export interface Comparison {
  sharedTokens: { symbol: string; a: string; b: string }[]
  onlyA: string[]
  onlyB: string[]
  sameFirstSource: { from: string; label: string | null } | null
  sharedLinks: { address: string; label: string; relationA: string; relationB: string }[]
  directLink: boolean
}

/** What two addresses have in common, from their Reveal results. Nothing is inferred beyond that. */
export function compare(a: RevealResult, b: RevealResult): Comparison {
  const bm = new Map(b.holdings.map((h) => [h.token.toLowerCase(), h]))
  const am = new Map(a.holdings.map((h) => [h.token.toLowerCase(), h]))
  const sharedTokens = a.holdings.filter((h) => bm.has(h.token.toLowerCase())).map((h) => ({ symbol: h.symbol, a: h.balance, b: bm.get(h.token.toLowerCase())!.balance }))
  const sa = a.firstSource?.from.toLowerCase()
  const sb = b.firstSource?.from.toLowerCase()
  const bl = new Map(b.links.map((l) => [l.address.toLowerCase(), l]))
  return {
    sharedTokens,
    onlyA: a.holdings.filter((h) => !bm.has(h.token.toLowerCase())).map((h) => h.symbol),
    onlyB: b.holdings.filter((h) => !am.has(h.token.toLowerCase())).map((h) => h.symbol),
    sameFirstSource: sa && sb && sa === sb && a.firstSource ? { from: a.firstSource.from, label: a.firstSource.label } : null,
    sharedLinks: a.links.filter((l) => bl.has(l.address.toLowerCase())).map((l) => ({ address: l.address, label: l.label, relationA: l.relation, relationB: bl.get(l.address.toLowerCase())!.relation })),
    directLink: a.links.some((l) => l.address.toLowerCase() === b.address.toLowerCase()) || b.links.some((l) => l.address.toLowerCase() === a.address.toLowerCase()),
  }
}
