// Pay links. The meta-address lives in the URL fragment, which browsers never send to a server.
import { META_PREFIX, parseMeta } from './stealth.ts'

export interface PayLink {
  meta: string
  label?: string
  asset?: string // 'eth' or a token address
  amount?: string
  note?: string
}

export function buildPayLink(origin: string, p: PayLink): string {
  const q = new URLSearchParams()
  if (p.label) q.set('label', p.label.slice(0, 40))
  if (p.asset) q.set('asset', p.asset)
  if (p.amount) q.set('amount', p.amount)
  if (p.note) q.set('note', p.note.slice(0, 80))
  const qs = q.toString()
  return `${origin}/pay#${p.meta.replace(META_PREFIX, '')}${qs ? '?' + qs : ''}`
}

/** Parses the fragment of a pay link. Returns null when the meta-address is not valid. */
export function parsePayHash(hash: string): PayLink | null {
  const raw = hash.replace(/^#/, '')
  const [m, qs = ''] = raw.split('?')
  const meta = m.startsWith(META_PREFIX) ? m : META_PREFIX + m
  try {
    parseMeta(meta)
  } catch {
    return null
  }
  const q = new URLSearchParams(qs)
  const asset = q.get('asset') ?? undefined
  const amount = q.get('amount') ?? undefined
  return {
    meta,
    label: q.get('label')?.slice(0, 40) || undefined,
    asset: asset && (asset === 'eth' || /^0x[0-9a-fA-F]{40}$/.test(asset)) ? asset : undefined,
    amount: amount && /^\d+(\.\d+)?$/.test(amount) ? amount : undefined,
    note: q.get('note')?.slice(0, 80) || undefined,
  }
}
