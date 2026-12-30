// Payroll: pay many stealth recipients from a CSV, one at a time through the connected wallet.
// Each recipient gets a new one-time address and an announcement, exactly like a single Send.
import { getAddress, isAddress, parseUnits, type Account, type Chain, type Hex, type PublicClient, type Transport, type WalletClient } from 'viem'
import { parsePayHash } from './paylink.ts'
import { META_PREFIX, parseMeta } from './stealth.ts'
import { erc20Abi, sendToStealth } from './shield.ts'

export const MAX_ROWS = 200

export interface PayRow {
  line: number // 1-based line in the file
  recipient: string // meta-address
  asset: Hex | null // null is BNB
  amount: string // decimal, as written
  note: string
  errors: string[]
}

/** Splits one CSV line. Handles quoted cells and doubled quotes. */
function cells(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  out.push(cur.trim())
  return out
}

/** Columns: recipient, asset, amount, note. Recipient is a meta-address or a pay link. A pay link can carry its own asset, amount and note. */
export function parsePayrollCsv(text: string): { rows: PayRow[]; tooMany: boolean } {
  const lines = text.split(/\r?\n/).map((l, i) => ({ l: l.trim(), n: i + 1 })).filter((x) => x.l && !x.l.startsWith('#'))
  if (lines.length && /^recipient\b/i.test(lines[0].l)) lines.shift()
  const rows: PayRow[] = []
  for (const { l, n } of lines.slice(0, MAX_ROWS)) {
    const [r = '', a = '', amt = '', note = ''] = cells(l)
    const errors: string[] = []
    let recipient = ''
    let asset: Hex | null = null
    let amount = amt
    let noteOut = note
    const link = r.includes('#') ? parsePayHash(r.slice(r.indexOf('#'))) : r.startsWith(META_PREFIX) ? parsePayHash(r) : null
    if (!link) errors.push('Recipient is not a valid meta-address or pay link')
    else {
      recipient = link.meta
      try { parseMeta(recipient) } catch { errors.push('Meta-address does not decode') }
      if (!a && link.asset && !/^(bnb|eth)$/i.test(link.asset)) asset = getAddress(link.asset)
      if (!amount && link.amount) amount = link.amount
      if (!noteOut && link.note) noteOut = link.note
    }
    if (a && !/^(bnb|eth)$/i.test(a)) {
      if (isAddress(a, { strict: false })) asset = getAddress(a.toLowerCase())
      else errors.push('Asset must be BNB or a token address')
    }
    if (!/^\d+(\.\d+)?$/.test(amount) || /^0+(\.0+)?$/.test(amount)) errors.push('Amount must be a number above zero')
    rows.push({ line: n, recipient, asset, amount, note: noteOut.slice(0, 80), errors })
  }
  return { rows, tooMany: lines.length > MAX_ROWS }
}

export interface Total {
  asset: Hex | null
  amount: string
  rows: number
}

/** Sum per asset over valid rows, exact to 18 decimals. */
export function totalsOf(rows: PayRow[]): Total[] {
  const m = new Map<string, { asset: Hex | null; sum: bigint; rows: number }>()
  for (const r of rows.filter((x) => x.errors.length === 0)) {
    const k = r.asset?.toLowerCase() ?? 'eth'
    const e = m.get(k) ?? { asset: r.asset, sum: 0n, rows: 0 }
    e.sum += parseUnits(r.amount, 18)
    e.rows++
    m.set(k, e)
  }
  return [...m.values()].map((e) => {
    const s = e.sum.toString().padStart(19, '0')
    return { asset: e.asset, amount: `${s.slice(0, -18)}.${s.slice(-18)}`.replace(/\.?0+$/, '') || '0', rows: e.rows }
  })
}

export type RowStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'skipped'
export interface RowResult {
  line: number
  status: RowStatus
  stealthAddress?: string
  transferHash?: string
  announceHash?: string
  error?: string
}

const REJECTED = /reject|denied|cancel/i

/** Sends valid rows in order. A failed row does not stop the run, except a rejection in the wallet, which skips the rest. */
export async function runPayroll(p: {
  publicClient: PublicClient
  walletClient: WalletClient<Transport, Chain | undefined, Account>
  rows: PayRow[]
  onStep?: (r: RowResult) => void
}): Promise<RowResult[]> {
  const todo = p.rows.filter((r) => r.errors.length === 0)
  const decimals = new Map<string, number>()
  const out: RowResult[] = []
  let stopped = false
  for (const r of todo) {
    let res: RowResult = { line: r.line, status: 'sending' }
    if (stopped) res = { line: r.line, status: 'skipped', error: 'Stopped after a rejection in the wallet' }
    else {
      p.onStep?.(res)
      try {
        let d = 18
        if (r.asset) {
          const k = r.asset.toLowerCase()
          if (!decimals.has(k)) decimals.set(k, Number(await p.publicClient.readContract({ address: r.asset, abi: erc20Abi, functionName: 'decimals' })))
          d = decimals.get(k)!
        }
        const sent = await sendToStealth({ publicClient: p.publicClient, walletClient: p.walletClient, meta: r.recipient, token: r.asset, amount: parseUnits(r.amount, d) })
        res = { line: r.line, status: 'sent', stealthAddress: sent.stealthAddress, transferHash: sent.transferHash, announceHash: sent.announceHash }
      } catch (e) {
        const msg = (e as Error).message.slice(0, 200)
        res = { line: r.line, status: 'failed', error: msg }
        if (REJECTED.test(msg)) stopped = true
      }
    }
    out.push(res)
    p.onStep?.(res)
  }
  return out
}

const q = (s: string) => `"${s.replace(/\s+/g, ' ').replace(/"/g, '""')}"`
/** A CSV record of the run, kept by the payer. Includes the one-time addresses and transaction hashes, which are public. */
export function summaryCsv(rows: PayRow[], results: RowResult[]): string {
  const by = new Map(results.map((r) => [r.line, r]))
  const head = 'line,asset,amount,note,status,one_time_address,transfer_tx,announce_tx,error'
  const body = rows.map((r) => {
    const x: { status: string; error?: string; stealthAddress?: string; transferHash?: string; announceHash?: string } = r.errors.length ? { status: 'invalid', error: r.errors.join('; ') } : by.get(r.line) ?? { status: 'queued' }
    return [r.line, r.asset ?? 'BNB', r.amount, q(r.note), x.status, x.stealthAddress ?? '', x.transferHash ?? '', x.announceHash ?? '', q(x.error ?? '')].join(',')
  })
  return [head, ...body].join('\n') + '\n'
}
