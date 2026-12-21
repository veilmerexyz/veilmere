import { useEffect, useState } from 'react'
import type { RevealResult } from '../core/reveal.ts'
import { diffSnap } from '../core/watchdiff.ts'
import { api } from './lib.ts'

export interface Watched {
  address: string
  score: number
  stockValueUsd: number
  tokens: number
  block: number
  at: number
  snap?: Record<string, number>
  /** Balance changes seen while this page was open. Newest first. */
  log?: { at: number; text: string }[]
}
const KEY = 'vm:watch'
const read = (): Watched[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Watched[]
  } catch {
    return []
  }
}
const write = (list: Watched[]) => {
  localStorage.setItem(KEY, JSON.stringify(list))
  window.dispatchEvent(new Event('vm-watch'))
}

export const addWatchAddress = (address: string) => {
  if (!read().some((w) => w.address.toLowerCase() === address.toLowerCase())) write([{ address, score: 0, stockValueUsd: 0, tokens: 0, block: 0, at: 0 }, ...read()])
}
export const exportWatch = () => JSON.stringify(read().map((w) => w.address))
export const importWatch = (text: string) => {
  const list = JSON.parse(text) as unknown
  if (!Array.isArray(list)) throw new Error('Not a list of addresses')
  for (const a of list) if (typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a)) addWatchAddress(a)
}
export const addWatch = (r: RevealResult) =>
  write([
    { address: r.address, score: r.score.value, stockValueUsd: r.stockValueUsd, tokens: r.holdings.length, block: r.block, at: Date.now(), snap: Object.fromEntries(r.holdings.map((h) => [h.symbol, Number(h.balance)])) },
    ...read().filter((w) => w.address.toLowerCase() !== r.address.toLowerCase()),
  ])
export const removeWatch = (a: string) => write(read().filter((w) => w.address !== a))
export const isWatched = (a: string) => read().some((w) => w.address.toLowerCase() === a.toLowerCase())

export function useWatch() {
  const [list, setList] = useState<Watched[]>(read)
  useEffect(() => {
    const on = () => setList(read())
    window.addEventListener('vm-watch', on)
    return () => window.removeEventListener('vm-watch', on)
  }, [])
  return list
}

export const WATCH_LIMIT_PUBLIC = 5

/** Polls watched addresses every two minutes while the page is open and notifies on balance changes. Nothing leaves the browser except the address read. */
export function useAlerts(on: boolean, force = 0) {
  useEffect(() => {
    if (!on) return
    let stop = false
    const tick = async () => {
      for (const w of read()) {
        if (stop) return
        try {
          const r = await api<RevealResult>(`/reveal/${w.address}?mode=fast`)
          const snap = Object.fromEntries(r.holdings.map((h) => [h.symbol, Number(h.balance)]))
          const changes = w.snap ? diffSnap(w.snap, snap) : []
          if (changes.length && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(`Veilmere: ${w.address.slice(0, 6)}...${w.address.slice(-4)}`, { body: changes.map((c) => `${c.symbol} ${c.from} to ${c.to}`).join(', ') })
          }
          write(read().map((x) => (x.address === w.address ? { ...x, log: changes.length ? [...changes.map((c) => ({ at: Date.now(), text: `${c.symbol} ${c.from} to ${c.to}` })), ...(x.log ?? [])].slice(0, 20) : x.log, snap, block: r.block, stockValueUsd: r.stockValueUsd, tokens: r.holdings.length, score: r.score.value, at: Date.now() } : x)))
        } catch {
          /* try again next round */
        }
      }
    }
    void tick()
    const id = setInterval(() => void tick(), 120_000)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [on, force])
}
