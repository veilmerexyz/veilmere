import { useCallback, useEffect, useRef, useState } from 'react'
import { formatUnits, getAddress, isAddress } from 'viem'
import { decryptKeys, type EncryptedBackup } from '../../core/backup.ts'
import { readAccount, scanAccount, sweepAll, totals, type Owned, type ScanProgress, type SweepOutcome } from '../../core/account.ts'
import { logsFromClient } from '../../core/shield.ts'
import type { StealthKeys } from '../../core/stealth.ts'
import { paymentsCsv, toViewKey, type ViewKeys } from '../../core/viewkey.ts'
import { download } from '../download.ts'
import { useKeys } from '../keystore.ts'
import { short } from '../lib.ts'
import { Link, Page } from '../ui.tsx'
import { Badge, Button, Card as Win, Field, Stat, StatRow, Table } from '../kit.tsx'
import { publicClient, robinhood, rpcTransport } from '../wallet.ts'

import { load, save, storeKey } from '../accountCache.ts'
import { Illo } from '../illos.tsx'
const EXPLORER = robinhood.blockExplorers.default.url
const DEPTHS: [string, string][] = [['30000000', 'Last 30M blocks'], ['9000000', 'Last 9M blocks'], ['150000000', 'Whole chain']]
type Row = Owned & { error?: string }

const amt = (v: bigint, d: number) => {
  const s = formatUnits(v, d)
  const [i, f = ''] = s.split('.')
  return f ? `${i}.${f.slice(0, 6).replace(/0+$/, '') || '0'}` : i
}

function Unlock() {
  const [, setKeys] = useKeys()
  const [file, setFile] = useState<EncryptedBackup | null>(null)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  return (
    <Win title="Load your keys" right="not loaded">
      <div className="pad empty">
        <Illo k="keys" /><h2>No keys in this tab</h2>
        <p>Account reads the announcer with your viewing key, in this browser. Load the encrypted backup you made on Receive, or create keys there.</p>
        <div className="btnrow">
          <label className="btn ghost filebtn">Choose backup file
            <input type="file" accept="application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setFile(JSON.parse(await f.text()) as EncryptedBackup); setMsg('') } catch { setMsg('That file is not a Veilmere backup.') } } }} />
          </label>
          <Link to="/receive" className="btn ghost">Create keys on Receive</Link>
        </div>
        {file && (
          <div className="btnrow">
            <input className="filter wide" type="password" placeholder="Backup password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button onClick={async () => { try { setKeys(await decryptKeys(file, pw)) } catch (e) { setMsg((e as Error).message) } }}>Unlock</button>
          </div>
        )}
        {msg && <p className="err">{msg}</p>}
      </div>
    </Win>
  )
}

export function AccountPage() {
  const [keys] = useKeys()
  return (
    <Page title="Account" status="Live (beta)" lede="See everything you received in one place. Account finds your one-time addresses with your viewing key, shows one balance, and moves funds to a wallet you choose.">
      {!keys ? <Unlock /> : <AccountBody scanKeys={keys} keys={keys} />}
    </Page>
  )
}

/** The account view. With full keys it can sweep; with only a view key (keys undefined) it reads and exports, and
 *  keeps nothing in this browser after the tab closes. */
export function AccountBody({ scanKeys, keys }: { scanKeys: ViewKeys; keys?: StealthKeys }) {
  const readOnly = !keys
  const [depth, setDepth] = useState('30000000')
  const [prog, setProg] = useState<ScanProgress | null>(null)
  const [origin, setOrigin] = useState<bigint>(0n)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [phase, setPhase] = useState<'idle' | 'scan' | 'read' | 'done' | 'error'>('idle')
  const [err, setErr] = useState('')
  const [dest, setDest] = useState('')
  const [out, setOut] = useState<SweepOutcome[]>([])
  const [busy, setBusy] = useState('')
  const stop = useRef({ aborted: false })

  const scan = useCallback(async (fresh: boolean) => {
    const meta = scanKeys.metaAddress
    stop.current = { aborted: false }
    setErr(''); setPhase('scan'); setOut([])
    try {
      const head = await publicClient.getBlockNumber({ cacheTime: 0 })
      if (fresh && !readOnly) localStorage.removeItem(storeKey(meta))
      const c = readOnly ? null : load(meta)
      const from = c ? c.cursor : head > BigInt(depth) ? head - BigInt(depth) : 0n
      const origin = c ? c.from : from
      setOrigin(origin)
      const p = await scanAccount({
        logs: logsFromClient(publicClient), from, head, viewPrivateKey: scanKeys.viewPrivateKey, spendPublicKey: scanKeys.spendPublicKey, known: c?.found, chunk: 2_000_000n, signal: stop.current,
        onProgress: (s) => { setProg({ ...s, done: s.cursor - origin, total: head - origin + 1n }); if (!readOnly) save(meta, origin, s) },
      })
      setProg({ ...p, done: p.cursor - origin, total: head - origin + 1n })
      setPhase('read')
      setRows(await readAccount(publicClient, p.found))
      setPhase('done')
    } catch (e) {
      setErr((e as Error).message.split('\n')[0].slice(0, 160))
      setPhase('error')
    }
  }, [scanKeys, readOnly, depth])

  useEffect(() => {
    void scan(false)
    return () => { stop.current.aborted = true }
  }, [scan])

  async function refresh() {
    if (!prog) return
    setBusy('read'); setRows(await readAccount(publicClient, prog.found)); setBusy('')
  }
  async function sweepRows(sel: Owned[]) {
    if (!keys || !isAddress(dest)) return
    setBusy('sweep'); setOut([])
    const acc: SweepOutcome[] = []
    await sweepAll({ client: publicClient, transport: rpcTransport, chain: robinhood, keys, rows: sel, to: getAddress(dest), onStep: (o) => { acc.push(o); setOut([...acc]) } })
    await refresh()
  }
  const receipt = (r: Owned) => {
    const f = r.found
    const asset = r.holdings.find((h) => (h.token ?? null) === f.token)
    download(`veilmere-receipt-${f.tx.slice(2, 10)}.txt`, 'text/plain', [
      'Veilmere payment receipt',
      `Asset: ${asset?.symbol ?? (f.token ? f.token : 'ETH')}`,
      `Announced amount: ${f.announced > 0n ? amt(f.announced, asset?.decimals ?? 18) : 'not stated'}`,
      `One-time address: ${f.stealthAddress}`,
      `Block: ${f.block}`,
      `Transaction: ${f.tx}`,
      `Explorer: ${EXPLORER}/tx/${f.tx}`,
      'Read from public chain data with the recipient viewing key. Transaction hashes, amounts and the payer are public.',
    ].join('\n'))
  }

  const exportCsv = () => {
    if (!rows) return
    download('veilmere-payments.csv', 'text/csv', paymentsCsv([...rows].map((r) => {
      const f = r.found
      const asset = r.holdings.find((h) => (h.token ?? null) === f.token)
      return {
        block: String(f.block), tx: f.tx, address: f.stealthAddress, asset: asset?.symbol ?? (f.token ?? 'ETH'),
        announced: f.announced > 0n ? amt(f.announced, asset?.decimals ?? 18) : '',
        holds: r.error ? 'read failed' : r.holdings.filter((h) => h.balance > 0n).map((h) => `${amt(h.balance, h.decimals)} ${h.symbol}`).join(', '),
      }
    })))
  }

  const tot = rows ? totals(rows) : []
  const funded = (rows ?? []).filter((r) => r.holdings.some((h) => h.balance > 0n))
  const pct = prog && prog.total > 0n ? Number((prog.done * 1000n) / prog.total) / 10 : 0
  const scanning = phase === 'scan' || phase === 'read'
  const destOk = isAddress(dest)

  return (
        <>
          <StatRow cols="2fr 1fr 1fr">
            <Stat wide label="Combined balance"
              value={scanning && !rows ? <span className="dim">Reading</span> : tot.length === 0 ? <span className="dim">0</span> : <span className="acct-tot">{tot.map((t) => <span key={t.token ?? 'eth'}>{amt(t.balance, t.decimals)} <em>{t.symbol}</em></span>)}</span>}
              sub={tot.length ? `Across ${funded.length} one-time ${funded.length === 1 ? 'address' : 'addresses'}` : phase === 'done' ? 'No funds at any one-time address' : undefined} />
            <Stat label="Payments found" value={prog ? prog.found.length : 'Not scanned'} sub={prog ? `Blocks ${origin.toLocaleString('en-US')} to ${(prog.cursor - 1n).toLocaleString('en-US')}` : undefined} />
            <Stat label="Status" value={{ idle: 'Idle', scan: 'Scanning', read: 'Reading', done: 'Up to date', error: 'Stopped' }[phase]} sub={prog?.retries ? `${prog.retries} RPC retries` : undefined} />
          </StatRow>

          {scanning && prog && (
            <div className="acct-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
              <div><i style={{ width: `${pct}%` }} /></div>
              <span>{phase === 'read' ? 'Reading balances' : `Scanning ${pct.toFixed(0)}%, ${prog.found.length} found. Progress is saved and resumes after a reload.`}</span>
            </div>
          )}
          {phase === 'error' && (
            <p className="callout warn">Scan stopped: {err}. The public RPC may be limiting requests. Progress up to block {prog?.cursor.toString() ?? 'start'} is saved. <button className="ghost" onClick={() => void scan(false)}>Resume</button></p>
          )}

          <Win title="Payments" right={prog ? `${prog.found.length} found` : 'scanning'}>
            {!rows && scanning && <div className="pad"><p className="note" style={{ margin: 0 }}>Reading the announcer. Payments appear here as they are found.</p></div>}
            {prog && prog.found.length > 0 && !rows && (
              <div className="tw"><table><tbody>{prog.found.map((f) => <tr key={f.tx + f.stealthAddress}><td className="m">{short(f.stealthAddress)}</td><td className="dim">{f.token ? short(f.token) : 'ETH'}</td><td className="r dim">{f.block}</td></tr>)}</tbody></table></div>
            )}
            {rows && rows.length === 0 && (
              readOnly
                ? <div className="pad empty"><Illo k="payments" /><h2>No payments yet</h2><p>Nothing was announced to this account in the scanned blocks. Payments appear here after the payer confirms.</p></div>
                : <div className="pad empty"><Illo k="payments" /><h2>No payments yet</h2><p>Nothing was announced to your keys in the scanned blocks. Share your invoice link on Receive. Payments appear here after the payer confirms.</p><Link to="/receive" className="btn ghost">Open Receive</Link></div>
            )}
            {rows && rows.length > 0 && (
              <Table head={[{ label: 'One-time address', w: '22%' }, { label: 'Holds now', right: true, w: '22%' }, { label: 'Status', w: '17%' }, { label: 'Block', right: true, w: '13%' }, { label: '', right: true, w: '26%' }]}>
                {[...rows].reverse().map((r) => {
                  const held = r.holdings.filter((h) => h.balance > 0n)
                  return (
                    <tr key={r.found.tx + r.found.stealthAddress}>
                      <td data-l="Address" className="m"><a href={`${EXPLORER}/address/${r.found.stealthAddress}`}>{short(r.found.stealthAddress)}</a></td>
                      <td data-l="Holds now" className="r m">{r.error ? <span className="err">read failed</span> : held.map((h) => `${amt(h.balance, h.decimals)} ${h.symbol}`).join(', ') || <span className="dim">none</span>}</td>
                      <td data-l="Status"><Badge on={!!held.length}>{r.error ? 'Unknown' : held.length ? 'Unswept' : 'Empty'}</Badge>{r.found.agent && <> <Badge>Agent</Badge></>}</td>
                      <td data-l="Block" className="r m"><a href={`${EXPLORER}/tx/${r.found.tx}`}>{r.found.block}</a></td>
                      <td data-l="" className="r"><span className="btnrow end"><Button variant="ghost" onClick={() => receipt(r)}>Receipt</Button>{!readOnly && <Button variant="ghost" disabled={!held.length || !destOk || !!busy} onClick={() => void sweepRows([r])}>Sweep</Button>}</span></td>
                    </tr>
                  )
                })}
              </Table>
            )}
          </Win>

          {!readOnly && <div className="grid2s">
            <Win title="Sweep to your own wallet" right="signed in this browser">
              <div className="pad form">
                <Field label="Destination"><input className="filter wide" value={dest} onChange={(e) => setDest(e.target.value)} placeholder="0x address that receives everything" spellCheck={false} /></Field>
                <p className="note" style={{ margin: 0 }}>The sweep is public. A wallet already known as yours becomes linked to these one-time addresses, so a fresh wallet keeps them apart.</p>
                <button disabled={!funded.length || !destOk || !!busy} onClick={() => void sweepRows(funded)}>{busy === 'sweep' ? 'Sweeping' : funded.length ? `Sweep all (${funded.length})` : 'Nothing to sweep'}</button>
                {dest && !destOk && <p className="err">Enter a full 0x address.</p>}
                {out.length > 0 && (
                  <ul className="acct-out">
                    {out.map((o, i) => (
                      <li key={i}>
                        <span className="mono">{short(o.address)}</span>
                        {o.hash ? <a className="ok-in" href={`${EXPLORER}/tx/${o.hash}`}>Swept, {short(o.hash)}</a> : o.needGas !== undefined ? <span className="err">Needs gas. Send about {amt(o.needGas, 18)} ETH to this address from another source.</span> : <span className="err">{o.error}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Win>
            <Win title="Gas and linking" right="read before sweeping">
              <div className="pad">
                <p style={{ marginTop: 0 }}>An ETH payment pays for its own sweep. A token payment needs ETH at its one-time address.</p>
                <p>Fund that gas from a source that is not your main wallet. A transfer from your main wallet to a one-time address links the two in public.</p>
                <p className="note" style={{ marginBottom: 0 }}>Veilmere never sends gas for you. A sweep needs ETH at the one-time address, so fund it from a source that is not your main wallet.</p>
              </div>
            </Win>
          </div>}
          <div className="btnrow">
            <select className="filter" value={depth} onChange={(e) => setDepth(e.target.value)} aria-label="Scan depth for a new scan">
              {DEPTHS.map(([v, l]) => <option key={v} value={v} style={{ background: '#111113' }}>{l}</option>)}
            </select>
            <button className="ghost" disabled={scanning} onClick={() => void scan(true)}>Rescan from scratch</button>
            <button className="ghost" disabled={scanning || !!busy} onClick={() => void scan(false)}>Check for new payments</button>
            <button className="ghost" disabled={!rows?.length} onClick={exportCsv}>Export CSV</button>
          </div>
          {keys && <ShareView keys={keys} />}
        </>
  )
}

/** Read-only access for an accountant or a teammate: they see every payment and balance, and cannot move funds. */
function ShareView({ keys }: { keys: StealthKeys }) {
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  const vk = toViewKey(keys)
  return (
    <Win title="Read-only access" right="view key">
      <div className="pad vk-share">
        <p style={{ marginTop: 0 }}>A view key lets someone else see this account: every payment, its one-time address and what it holds now. It cannot sign anything, so it cannot move funds.</p>
        <p className="note">Give it only to someone you would show your statements to. It shows all past and future payments to these keys, and it cannot be taken back: to end access, create new keys and move your funds.</p>
        {shown && <p className="mono vk-val">{vk}</p>}
        <div className="btnrow">
          <button className="ghost" onClick={() => setShown(!shown)}>{shown ? 'Hide view key' : 'Show view key'}</button>
          <button className="ghost" onClick={() => void navigator.clipboard.writeText(vk).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) })}>{copied ? 'Copied' : 'Copy view key'}</button>
          <Link to="/view" className="btn ghost">Open the read-only page</Link>
        </div>
      </div>
    </Win>
  )
}
