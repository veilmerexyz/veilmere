// Keys live in memory for this tab only. Navigating between pages keeps them; a reload clears them, and the
// encrypted backup is the only copy that ever leaves memory.
import { useSyncExternalStore } from 'react'
import type { StealthKeys } from '../core/stealth.ts'

let keys: StealthKeys | null = null
const subs = new Set<() => void>()
export const setKeys = (k: StealthKeys | null) => {
  keys = k
  subs.forEach((f) => f())
}
const sub = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
export const useKeys = () => [useSyncExternalStore(sub, () => keys), setKeys] as const
