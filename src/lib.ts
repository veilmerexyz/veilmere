import { SITE_URL } from './site.ts'

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
export const usd = (n: number | null, dp = 2) =>
  n === null ? 'n/a' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
export const num = (s: string | number, dp = 4) => {
  const n = Number(s)
  return n.toLocaleString('en-US', { maximumFractionDigits: dp })
}
export const isAddr = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim())

// Identical GETs made within a minute share one request. A page that shows the same example wallet in several places reads it once.
const inflight = new Map<string, { at: number; p: Promise<unknown> }>()
export function api<T>(path: string): Promise<T> {
  const hit = inflight.get(path)
  if (hit && Date.now() - hit.at < 60_000) return hit.p as Promise<T>
  const p = (async () => {
    // A slow chain read must end in an error the page can show, never in an endless loading state.
    const res = await fetch(path, { signal: AbortSignal.timeout(45_000) }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? 'The chain data source took too long to answer. Try again in a moment' : 'Could not reach the server. Check your connection and try again')
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error((body as { message?: string }).message ?? `Request failed (${res.status})`)
    return body as T
  })()
  inflight.set(path, { at: Date.now(), p })
  p.catch(() => inflight.delete(path))
  return p
}
export const apiUrl = (path: string) => `${SITE_URL}${path}`
