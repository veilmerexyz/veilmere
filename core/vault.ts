// Key Vault: split the stealth keys into N shares so that any K of them restore the keys and fewer than K reveal nothing.
// Shamir secret sharing over GF(256), byte by byte. Randomness comes from WebCrypto. Everything runs locally.
import type { StealthKeys } from './stealth.ts'

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0) // multiply by 3, the generator
    x &= 0xff
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
})()
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]])
const div = (a: number, b: number) => (a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255])

const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))
const hex = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('')
const check = async (secret: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', secret as BufferSource)).slice(0, 4)

/** Evaluates the polynomial with the given coefficients (constant term first) at x. */
const evalAt = (coef: Uint8Array, x: number) => {
  let y = 0
  for (let i = coef.length - 1; i >= 0; i--) y = mul(y, x) ^ coef[i]
  return y
}

export const SHARE_PREFIX = 'vmshare1'

/** Share format: vmshare1.K.setId.X.data, where data is the share bytes followed by a 4 byte check of the secret. */
export async function splitSecret(secret: Uint8Array, n: number, k: number): Promise<string[]> {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 2 || n < k || n > 10) throw new Error('Choose 2 to 10 shares, with a threshold of at least 2 and at most the number of shares')
  const setId = hex(crypto.getRandomValues(new Uint8Array(4)))
  const chk = await check(secret)
  const ys = Array.from({ length: n }, () => new Uint8Array(secret.length + 4))
  for (let b = 0; b < secret.length + 0; b++) {
    const coef = crypto.getRandomValues(new Uint8Array(k))
    coef[0] = secret[b]
    for (let i = 0; i < n; i++) ys[i][b] = evalAt(coef, i + 1)
  }
  for (let i = 0; i < n; i++) ys[i].set(chk, secret.length)
  return ys.map((y, i) => `${SHARE_PREFIX}.${k}.${setId}.${i + 1}.${b64u(y)}`)
}

export async function combineShares(shares: string[]): Promise<Uint8Array> {
  const parsed = shares.map((s) => {
    const [p, k, setId, x, data] = s.trim().split('.')
    if (p !== SHARE_PREFIX || !k || !setId || !x || !data) throw new Error('Not a Veilmere share')
    return { k: Number(k), setId, x: Number(x), y: unb64u(data) }
  })
  if (parsed.length === 0) throw new Error('Paste at least one share')
  const { k, setId } = parsed[0]
  if (parsed.some((p) => p.setId !== setId || p.k !== k)) throw new Error('These shares belong to different sets')
  const uniq = [...new Map(parsed.map((p) => [p.x, p])).values()]
  if (uniq.length < k) throw new Error(`Need ${k} different shares, got ${uniq.length}`)
  const use = uniq.slice(0, k)
  const len = use[0].y.length
  if (use.some((u) => u.y.length !== len) || len < 5) throw new Error('A share is damaged')
  const out = new Uint8Array(len - 4)
  for (let b = 0; b < out.length + 4; b++) {
    let v = 0
    for (const i of use) {
      let l = 1
      for (const j of use) if (j !== i) l = mul(l, div(j.x, i.x ^ j.x))
      v ^= mul(i.y[b], l)
    }
    if (b < out.length) out[b] = v
    else if (v !== (await check(out))[b - out.length]) throw new Error('The shares do not match. One may be damaged or from another set.')
  }
  return out
}

const dec = new TextDecoder()
const enc = new TextEncoder()
export const splitKeys = (keys: StealthKeys, n: number, k: number) => splitSecret(enc.encode(JSON.stringify(keys)), n, k)
export async function recoverKeys(shares: string[]): Promise<StealthKeys> {
  const keys = JSON.parse(dec.decode(await combineShares(shares))) as StealthKeys
  if (!keys.metaAddress || !keys.viewPrivateKey || !keys.spendPrivateKey) throw new Error('The recovered data is not a Veilmere key set')
  return keys
}
