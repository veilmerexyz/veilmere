// The unlocked address book lives in memory for this tab. Only the encrypted copy is stored.
import { useSyncExternalStore } from 'react'
import { openBook, sealBook, type Contact, type SealedBook } from '../core/contacts.ts'

const KEY = 'veilmere:contacts'
let book: Contact[] | null = null
let password = ''
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export const savedBook = (): SealedBook | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as SealedBook | null
  } catch {
    return null
  }
}
const persist = async () => localStorage.setItem(KEY, JSON.stringify(await sealBook(book ?? [], password)))

export async function createBook(pw: string) {
  await sealBook([], pw) // validates the password
  book = []
  password = pw
  await persist()
  emit()
}
export async function unlockBook(pw: string, sealed: SealedBook | null = savedBook()) {
  if (!sealed) throw new Error('No saved contacts in this browser')
  book = await openBook(sealed, pw)
  password = pw
  if (sealed !== savedBook()) await persist()
  emit()
}
export async function setContacts(next: Contact[]) {
  book = next
  await persist()
  emit()
}
export function lockBook() {
  book = null
  password = ''
  emit()
}
export const useContacts = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => book)
