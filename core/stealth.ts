// ERC-5564 style stealth addresses (scheme 1, secp256k1 with a one byte view tag).
// Pure functions. Nothing here touches the network. Keys never leave the caller.
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'

const Point = secp256k1.Point
const N = Point.Fn.ORDER

export const META_PREFIX = 'st:eth:0x'

export interface StealthKeys {
  spendPrivateKey: string
  viewPrivateKey: string
  spendPublicKey: string
  viewPublicKey: string
  metaAddress: string
}
export interface StealthPayment {
  stealthAddress: string
  ephemeralPublicKey: string
  viewTag: string
}
export interface StealthRecovery {
  stealthAddress: string
  stealthPrivateKey: string
}

const strip = (h: string) => (h.startsWith('0x') ? h.slice(2) : h)
const toBig = (b: Uint8Array) => BigInt('0x' + bytesToHex(b))
const to32 = (n: bigint) => hexToBytes(n.toString(16).padStart(64, '0'))
const rand = () => secp256k1.utils.randomSecretKey()

/** Ethereum address of a public key point. Checksummed. */
export function addressOf(pub: InstanceType<typeof Point>): string {
  const xy = pub.toBytes(false).slice(1)
  const raw = bytesToHex(keccak_256(xy)).slice(-40)
  return checksum(raw)
}

function checksum(raw: string): string {
  const hash = bytesToHex(keccak_256(new TextEncoder().encode(raw)))
  let out = '0x'
  for (let i = 0; i < 40; i++) out += parseInt(hash[i], 16) >= 8 ? raw[i].toUpperCase() : raw[i]
  return out
}

export function generateKeys(): StealthKeys {
  const spend = rand()
  const view = rand()
  const spendPub = bytesToHex(secp256k1.getPublicKey(spend, true))
  const viewPub = bytesToHex(secp256k1.getPublicKey(view, true))
  return {
    spendPrivateKey: '0x' + bytesToHex(spend),
    viewPrivateKey: '0x' + bytesToHex(view),
    spendPublicKey: '0x' + spendPub,
    viewPublicKey: '0x' + viewPub,
    metaAddress: META_PREFIX + spendPub + viewPub,
  }
}

export function parseMeta(meta: string): { spend: Uint8Array; view: Uint8Array } {
  const m = meta.trim()
  if (!m.startsWith(META_PREFIX) || m.length !== META_PREFIX.length + 132) throw new Error('Not a stealth meta-address')
  const body = hexToBytes(m.slice(META_PREFIX.length))
  const spend = body.slice(0, 33)
  const view = body.slice(33)
  Point.fromBytes(spend)
  Point.fromBytes(view)
  return { spend, view }
}

/** Hash of the shared secret: keccak256 of the x coordinate of the shared point. */
function sharedHash(secret: Uint8Array, otherPub: Uint8Array): bigint {
  const shared = secp256k1.getSharedSecret(secret, otherPub, true)
  return toBig(keccak_256(shared.slice(1)))
}

/** Sender side. Derives a one-time address for a recipient meta-address. */
export function deriveStealth(meta: string, ephemeralPrivateKey?: string): StealthPayment {
  const { spend, view } = parseMeta(meta)
  const eph = ephemeralPrivateKey ? hexToBytes(strip(ephemeralPrivateKey)) : rand()
  const h = sharedHash(eph, view)
  const stealthPub = Point.fromBytes(spend).add(Point.BASE.multiply(h % N))
  const tag = bytesToHex(to32(h).slice(0, 1))
  return {
    stealthAddress: addressOf(stealthPub),
    ephemeralPublicKey: '0x' + bytesToHex(secp256k1.getPublicKey(eph, true)),
    viewTag: '0x' + tag,
  }
}

/** Receiver side, viewing key only. Returns the stealth address if the announcement is for this recipient. */
export function checkAnnouncement(ephemeralPublicKey: string, viewTag: string, viewPrivateKey: string, spendPublicKey: string): string | null {
  const R = hexToBytes(strip(ephemeralPublicKey))
  const h = sharedHash(hexToBytes(strip(viewPrivateKey)), R)
  if (bytesToHex(to32(h).slice(0, 1)) !== strip(viewTag).toLowerCase()) return null
  const pub = Point.fromBytes(hexToBytes(strip(spendPublicKey))).add(Point.BASE.multiply(h % N))
  return addressOf(pub)
}

/** Receiver side. Recovers the private key that controls the stealth address. */
export function recoverStealth(ephemeralPublicKey: string, viewPrivateKey: string, spendPrivateKey: string): StealthRecovery {
  const R = hexToBytes(strip(ephemeralPublicKey))
  const h = sharedHash(hexToBytes(strip(viewPrivateKey)), R)
  const priv = (toBig(hexToBytes(strip(spendPrivateKey))) + h) % N
  if (priv === 0n) throw new Error('Invalid derived key')
  const pub = Point.BASE.multiply(priv)
  return { stealthAddress: addressOf(pub), stealthPrivateKey: '0x' + bytesToHex(to32(priv)) }
}
