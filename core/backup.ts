// Password-encrypted key backup. WebCrypto only: PBKDF2 (SHA-256) into AES-GCM. Nothing leaves the device.
import type { StealthKeys } from './stealth.ts'

const ITER = 310_000
const enc = new TextEncoder()
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function key(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export interface EncryptedBackup {
  app: 'veilmere'
  v: 1
  kdf: 'PBKDF2-SHA256'
  iter: number
  salt: string
  iv: string
  data: string
  metaAddress: string // public, lets you identify the file without the password
}

export async function encryptKeys(keys: StealthKeys, password: string): Promise<EncryptedBackup> {
  if (password.length < 8) throw new Error('Use a password of at least 8 characters')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), enc.encode(JSON.stringify(keys)))
  return { app: 'veilmere', v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)), metaAddress: keys.metaAddress }
}

export async function decryptKeys(file: EncryptedBackup, password: string): Promise<StealthKeys> {
  if (file.app !== 'veilmere' || file.v !== 1) throw new Error('Not a Veilmere backup')
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) as BufferSource }, await key(password, unb64(file.salt)), unb64(file.data) as BufferSource)
    return JSON.parse(new TextDecoder().decode(pt)) as StealthKeys
  } catch {
    throw new Error('Wrong password or damaged file')
  }
}
