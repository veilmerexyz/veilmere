import type { ScanProgress } from '../core/account.ts'
import type { Found } from '../core/shield.ts'

export type Stored = { cursor: string; from: string; found: (Omit<Found, 'announced'> & { announced: string })[] }

export const storeKey = (meta: string) => `veilmere:account:${meta.slice(-20)}`
export const load = (meta: string): { cursor: bigint; from: bigint; found: Found[] } | null => {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey(meta)) ?? 'null') as Stored | null
    return s ? { cursor: BigInt(s.cursor), from: BigInt(s.from), found: s.found.map((f) => ({ ...f, announced: BigInt(f.announced) })) } : null
  } catch {
    return null
  }
}
export const save = (meta: string, from: bigint, p: ScanProgress) =>
  localStorage.setItem(storeKey(meta), JSON.stringify({ cursor: p.cursor.toString(), from: from.toString(), found: p.found.map((f) => ({ ...f, announced: f.announced.toString() })) } satisfies Stored))

