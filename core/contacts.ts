// Contacts: an address book of recipient meta-addresses, encrypted with a password and kept in this browser.
// PBKDF2 into AES-GCM, same scheme as the key backup. No server, and the password never leaves the page.
import { parsePayHash } from './paylink.ts'
import { META_PREFIX } from './stealth.ts'

export interface Contact {
  id: string
  label: string
  meta: string
  note: string
}
export interface SealedBook {
  app: 'veilmere-contacts'
  v: 1
  iter: number
  salt: string
  iv: string
  data: string
}

const ITER = 310_000
const enc = new TextEncoder()
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function key(password: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function sealBook(contacts: Contact[], password: string): Promise<SealedBook> {
  if (password.length < 8) throw new Error('Use a password of at least 8 characters')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, ITER), enc.encode(JSON.stringify(contacts)))
  return { app: 'veilmere-contacts', v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)) }
}

export async function openBook(sealed: SealedBook, password: string): Promise<Contact[]> {
  if (sealed.app !== 'veilmere-contacts' || sealed.v !== 1) throw new Error('Not a Veilmere contacts file')
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) as BufferSource }, await key(password, unb64(sealed.salt), sealed.iter), unb64(sealed.data) as BufferSource)
    return JSON.parse(new TextDecoder().decode(pt)) as Contact[]
  } catch {
    throw new Error('Wrong password or damaged file')
  }
}

/** Accepts a meta-address or a pay link. Returns the list with the contact added, or throws with a reason. */
export function addContact(list: Contact[], input: { label: string; recipient: string; note?: string }): Contact[] {
  const label = input.label.trim().slice(0, 40)
  if (!label) throw new Error('Give the contact a label')
  const r = input.recipient.trim()
  const link = r.includes('#') ? parsePayHash(r.slice(r.indexOf('#'))) : r.startsWith(META_PREFIX) ? parsePayHash(r) : null
  if (!link) throw new Error('Paste a meta-address (st:eth:0x...) or a pay link')
  if (list.some((c) => c.meta === link.meta)) throw new Error('This meta-address is already saved')
  if (list.some((c) => c.label.toLowerCase() === label.toLowerCase())) throw new Error('A contact with this label exists')
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')
  return [...list, { id, label, meta: link.meta, note: (input.note ?? '').trim().slice(0, 80) }]
}

export const removeContact = (list: Contact[], id: string) => list.filter((c) => c.id !== id)

/** One payroll CSV line per contact, with the asset and amount given. */
export const payrollLines = (list: Contact[], asset: string, amount: string) => list.map((c) => `${c.meta},${asset},${amount},${c.label.replace(/,/g, ' ')}`).join('\n')
