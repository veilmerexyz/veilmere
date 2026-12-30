// View keys: read-only access to a stealth account. A view key holds the viewing private key and the spending PUBLIC
// key. That is enough to find every payment and read its balance, and not enough to move anything: spending needs the
// spending private key, which a view key never contains. Pure functions, no network.
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { META_PREFIX, type StealthKeys } from './stealth.ts'

export const VIEW_PREFIX = 'vk:eth:0x'

/** What a read-only holder gets: enough to scan, nothing to spend. */
export interface ViewKeys {
  viewPrivateKey: string
  spendPublicKey: string
  metaAddress: string
}

const strip = (h: string) => (h.startsWith('0x') ? h.slice(2) : h).toLowerCase()

/** Encodes a view key: 32 bytes viewing private key, then 33 bytes compressed spending public key. */
export function toViewKey(k: Pick<StealthKeys, 'viewPrivateKey' | 'spendPublicKey'>): string {
  return VIEW_PREFIX + strip(k.viewPrivateKey) + strip(k.spendPublicKey)
}

/** Parses and checks a view key. Throws with a sentence a person can act on. */
export function parseViewKey(raw: string): ViewKeys {
  const s = raw.trim()
  if (!s.startsWith(VIEW_PREFIX)) throw new Error('A view key starts with vk:eth:0x.')
  const body = s.slice(VIEW_PREFIX.length)
  if (!/^[0-9a-fA-F]{130}$/.test(body)) throw new Error('A view key has 130 hex characters after vk:eth:0x.')
  const view = hexToBytes(body.slice(0, 64))
  const spendPub = hexToBytes(body.slice(64))
  if (!secp256k1.utils.isValidSecretKey(view)) throw new Error('The viewing part of this key is not valid.')
  try {
    secp256k1.Point.fromBytes(spendPub)
  } catch {
    throw new Error('The spending public key in this view key is not valid.')
  }
  const viewPub = bytesToHex(secp256k1.getPublicKey(view, true))
  return { viewPrivateKey: '0x' + bytesToHex(view), spendPublicKey: '0x' + bytesToHex(spendPub), metaAddress: META_PREFIX + bytesToHex(spendPub) + viewPub }
}

/** One row per payment for an accountant: CSV with a header, values quoted when needed. */
export function paymentsCsv(rows: { block: string; tx: string; address: string; asset: string; announced: string; holds: string }[]): string {
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = ['block', 'transaction', 'one_time_address', 'asset', 'announced_amount', 'holds_now']
  return [head.join(','), ...rows.map((r) => [r.block, r.tx, r.address, r.asset, r.announced, r.holds].map(q).join(','))].join('\n') + '\n'
}
