import { useEffect, useMemo, useState } from 'react'
import { MAX_ROWS, parsePayrollCsv, runPayroll, summaryCsv, totalsOf, type RowResult } from '../../core/payroll.ts'
import { download } from '../download.ts'
import { USDC } from '../../core/config.ts'
import { api, short } from '../lib.ts'
import { EXPLORER } from '../site.ts'
import { Page } from '../ui.tsx'
import { Badge, Button, Card as Win, Stat, StatRow, Table } from '../kit.tsx'
import { connectWallet, hasWallet, publicClient } from '../wallet.ts'
import { ContactPicker } from './Contacts.tsx'
import { PreSend } from './PreSend.tsx'
import { recordSent } from '../sentLog.ts'

type Wallet = Awaited<ReturnType<typeof connectWallet>>
const TEMPLATE = 'recipient,asset,amount,note\nst:eth:0x...,BNB,0.05,March\n'

export function PayrollPage() {
  const [text, setText] = useState('')
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [results, setResults] = useState<Record<number, RowResult>>({})
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const parsed = useMemo(() => parsePayrollCsv(text), [text])
  const rows = parsed.rows
  const valid = rows.filter((r) => r.errors.length === 0)
  const totals = totalsOf(rows)
  const done = Object.values(results)
  const finished = done.length > 0 && !busy
  const [names, setNames] = useState<Record<string, string>>({ [USDC.toLowerCase()]: 'USDC' })
  useEffect(() => {
    api<{ tokens: { address: string; symbol: string }[] }>('/tokens').then((r) => setNames((n) => ({ ...n, ...Object.fromEntries(r.tokens.map((t) => [t.address.toLowerCase(), t.symbol])) }))).catch(() => {})
  }, [])

  async function run() {
    if (!wallet) return
    setBusy(true); setConfirm(false); setResults({}); setErr('')
    try {
      const res = await runPayroll({ publicClient, walletClient: wallet.walletClient, rows, onStep: (r) => setResults((s) => ({ ...s, [r.line]: r })) })
      recordSent(...res.filter((x) => x.status === 'sent').map((x) => rows.find((r) => r.line === x.line)?.recipient ?? ''))
    } catch (e) {
      setErr((e as Error).message.slice(0, 160))
    }
    setBusy(false)
  }
  const label = (a: string | null) => (a ? (names[a.toLowerCase()] ?? short(a)) : 'BNB')

  return (
    <Page title="Payroll" status="Live (beta)" lede="Pay many people from one CSV. Each recipient gets a new one-time address, and you sign each payment in your wallet.">
      <Win title="Recipients" right={`up to ${MAX_ROWS} rows`}>
        <div className="pad form">
          <p className="note">One recipient per line: recipient, asset, amount, note. The recipient is a meta-address or a pay link. The asset is BNB or a token address.</p>
          <textarea className="filter wide" rows={7} value={text} onChange={(e) => { setText(e.target.value); setResults({}) }} placeholder={TEMPLATE} spellCheck={false} aria-label="Payroll CSV" />
          <div className="btnrow">
            <label className="btn ghost filebtn">Choose CSV file
              <input type="file" accept=".csv,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setResults({}) } }} />
            </label>
            <Button variant="ghost" onClick={() => download('veilmere-payroll-template.csv', 'text/csv', TEMPLATE)}>Download template</Button>
          </div>
          <ContactPicker onPick={(meta, l) => setText((t) => `${t.trim() ? t.replace(/\n*$/, '\n') : ''}${meta},BNB,,${l.replace(/,/g, ' ')}\n`)} />
        </div>
      </Win>

      {rows.length > 0 && (
        <>
          <StatRow cols="1fr 1fr 1fr">
            <Stat wide label="Ready to send" value={`${valid.length} of ${rows.length}`} sub={rows.length - valid.length ? `${rows.length - valid.length} rows need a fix` : 'All rows are valid'} />
            <Stat label="Total" value={totals.length ? totals.map((t) => `${t.amount} ${label(t.asset)}`).join(' + ') : 'No valid rows'} sub="Before gas" />
            <Stat label="Sent" value={done.filter((r) => r.status === 'sent').length} sub={done.some((r) => r.status === 'failed') ? `${done.filter((r) => r.status === 'failed').length} failed` : undefined} />
          </StatRow>
          <Win title="Preview" right={parsed.tooMany ? `only the first ${MAX_ROWS} rows are read` : `${rows.length} rows`}>
            <Table head={[{ label: 'Line', w: '8%' }, { label: 'Recipient', w: '26%' }, { label: 'Amount', right: true, w: '18%' }, { label: 'Note', w: '16%' }, { label: 'Status', w: '32%' }]}>
              {rows.map((r) => {
                const x = results[r.line]
                return (
                  <tr key={r.line}>
                    <td data-l="Line" className="m">{r.line}</td>
                    <td data-l="Recipient" className="m">{r.recipient ? `${r.recipient.slice(0, 12)}...${r.recipient.slice(-6)}` : <span className="dim">None</span>}</td>
                    <td data-l="Amount" className="r m">{r.amount || 'missing'} {label(r.asset)}</td>
                    <td data-l="Note" className="dim">{r.note || 'None'}</td>
                    <td data-l="Status">
                      {r.errors.length ? <span className="err">{r.errors.join('. ')}</span>
                        : x?.status === 'sent' ? <><Badge on>Sent</Badge> <a href={`${EXPLORER}/tx/${x.announceHash}`}>{short(x.stealthAddress ?? '')}</a></>
                        : x?.status === 'sending' ? <span className="dim">Confirm in wallet</span>
                        : x?.status === 'failed' ? <span className="err">Failed: {x.error}</span>
                        : x?.status === 'skipped' ? <span className="dim">Skipped</span>
                        : <Badge>Queued</Badge>}
                    </td>
                  </tr>
                )
              })}
            </Table>
          </Win>

          <Win title="Send" right={wallet ? short(wallet.account) : 'wallet not connected'}>
            <div className="pad form">
              {!wallet ? (
                <div className="btnrow"><Button disabled={!hasWallet()} onClick={() => void connectWallet().then(setWallet).catch((e: Error) => setErr(e.message))}>{hasWallet() ? 'Connect wallet' : 'No browser wallet found'}</Button></div>
              ) : !confirm ? (
                <div className="btnrow"><Button disabled={busy || valid.length === 0} onClick={() => setConfirm(true)}>{busy ? 'Sending' : `Send ${valid.length} payments`}</Button></div>
              ) : (
                <div className="callout">
                  <span>You are about to send {totals.map((t) => `${t.amount} ${label(t.asset)}`).join(' and ')} to {valid.length} recipients. Each payment is two transactions, a transfer and an announcement, so your wallet asks {valid.length * 2} times and you pay gas for each. Payments go out one at a time and cannot be recalled.</span>
                  <span className="btnrow"><Button onClick={() => void run()}>Confirm and send</Button><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button></span>
                </div>
              )}
              {err && <p className="err">{err}</p>}
              {finished && <div className="btnrow"><Button variant="ghost" onClick={() => download('veilmere-payroll-summary.csv', 'text/csv', summaryCsv(rows, done))}>Download summary CSV</Button></div>}
            </div>
          </Win>
        </>
      )}
      {wallet && valid.length > 0 && <PreSend payer={wallet.account} dests={[...new Set(valid.map((r) => r.recipient))]} />}
      <p className="note">If a row fails after its transfer, the funds stay at that one-time address and the summary shows it. A rejection in your wallet skips the rows after it.</p>
    </Page>
  )
}
