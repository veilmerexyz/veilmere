export type Snap = Record<string, number> // symbol -> balance

export interface Change {
  symbol: string
  from: number
  to: number
}

/** Stock token balance changes between two snapshots. Tiny float noise is ignored. */
export function diffSnap(prev: Snap, next: Snap): Change[] {
  const out: Change[] = []
  for (const s of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const a = prev[s] ?? 0
    const b = next[s] ?? 0
    if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a))) out.push({ symbol: s, from: a, to: b })
  }
  return out.sort((x, y) => x.symbol.localeCompare(y.symbol))
}
