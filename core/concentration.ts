// Concentration from a holder snapshot. Shares are percent of total supply.
export interface Concentration {
  top1: number
  top10: number
  top10Unlabeled: number
  /** Herfindahl index over the listed holders, 0-10000. A lower bound: holders outside the list are not counted. */
  hhi: number
  listed: number
}

export function concentration(top: { share: number | null; label: string | null }[]): Concentration | null {
  const s = top.filter((t): t is { share: number; label: string | null } => t.share !== null)
  if (s.length === 0) return null
  const r2 = (n: number) => Math.round(n * 100) / 100
  const sum = (a: typeof s) => r2(a.reduce((n, x) => n + x.share, 0))
  const first = s.slice(0, 10)
  return {
    top1: s[0].share,
    top10: sum(first),
    top10Unlabeled: sum(first.filter((x) => !x.label)),
    hhi: r2(s.reduce((n, x) => n + x.share * x.share, 0)),
    listed: s.length,
  }
}
