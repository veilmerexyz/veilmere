import { useCallback, useEffect, useRef, useState } from 'react'
import { formatUnits, getAddress, isAddress, type Hex } from 'viem'
import { DOCUMENTED_SPENDERS, approvalLogsFromClient, readApprovals, revokeRows, scanApprovals, type ApprovalRow, type ApprovalScan, type Pair, type RevokeOutcome } from '../../core/approvalScan.ts'
import { short } from '../lib.ts'
import { EXPLORER } from '../site.ts'
import { Page, Pasteable } from '../ui.tsx'
import { Badge, Button, Card as Win, Stat, StatRow, Table } from '../kit.tsx'
import { connectWallet, hasWallet, publicClient } from '../wallet.ts'
import { Illo } from '../illos.tsx'

type Wallet = Awaited<ReturnType<typeof connectWallet>>
const DEPTHS: [string, string][] = [['192000', 'Last 24 hours'], ['1344000', 'Last 7 days'], ['5760000', 'Last 30 days']]
const storeKey = (a: string) => `veilmere:approvals:${a.slice(-20).toLowerCase()}`
type Stored = { cursor: string; from: string; pairs: Pair[] }
const load = (a: string): { cursor: bigint; from: bigint; pairs: Pair[] } | null => {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey(a)) ?? 'null') as Stored | null
    return s ? { cursor: BigInt(s.cursor), from: BigInt(s.from), pairs: s.pairs } : null
  } catch {
    return null
  }
}
const save = (a: string, from: bigint, s: ApprovalScan) => localStorage.setItem(storeKey(a), JSON.stringify({ cursor: s.cursor.toString(), from: from.toString(), pairs: s.pairs } satisfies Stored))
const key = (r: { token: string; spender: string }) => `${r.token.toLowerCase()}:${r.spender.toLowerCase()}`
const amount = (r: ApprovalRow) => (r.unlimited ? 'Unlimited' : formatUnits(r.amount, r.decimals).replace(/(\.\d{4})\d+/, '$1'))

export function ApprovalsPage() {
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [watch, setWatch] = useState(() => new URLSearchParams(location.search).get('a') ?? '')
  const [depth, setDepth] = useState('1344000')
  const [prog, setProg] = useState<ApprovalScan | null>(null)
  const [rows, setRows] = useState<ApprovalRow[] | null>(null)
  const [phase, setPhase] = useState<'idle' | 'scan' | 'read' | 'done' | 'error'>('idle')
  const [err, setErr] = useState('')
  const [status, setStatus] = useState<Record<string, RevokeOutcome>>({})
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const stop = useRef({ aborted: false })

  const owner = wallet ? wallet.account : isAddress(watch) ? getAddress(watch) : null
  const mine = !!wallet && !!owner && wallet.account.toLowerCase() === owner.toLowerCase()

  const scan = useCallback(async (fresh: boolean) => {
    if (!owner) return
    stop.current = { aborted: false }
    setErr(''); setPhase('scan'); setStatus({}); setConfirm(false)
    try {
      const head = await publicClient.getBlockNumber({ cacheTime: 0 })
      if (fresh) localStorage.removeItem(storeKey(owner))
      const c = load(owner)
      const from = c ? c.cursor : head > BigInt(depth) ? head - BigInt(depth) : 0n
      const origin = c ? c.from : from
      const s = await scanApprovals({
        logs: approvalLogsFromClient(publicClient, owner as Hex), from, head, known: c?.pairs, signal: stop.current,
        onProgress: (p) => { setProg({ ...p, done: p.cursor - origin, total: head - origin + 1n }); save(owner, origin, p) },
      })
      setProg({ ...s, done: s.cursor - origin, total: head - origin + 1n })
      setPhase('read')
      setRows(await readApprovals(publicClient, owner as Hex, s.pairs, DOCUMENTED_SPENDERS))
      setPhase('done')
    } catch (e) {
      setErr((e as Error).message.split('\n')[0].slice(0, 160))
      setPhase('error')
    }
  }, [owner, depth])

  useEffect(() => {
    if (owner) void scan(false)
    return () => { stop.current.aborted = true }
  }, [owner, scan])

  async function revoke(list: ApprovalRow[]) {
    if (!wallet || !mine) return
    setBusy(true); setConfirm(false)
    await revokeRows({ walletClient: wallet.walletClient, publicClient, owner: wallet.account, rows: list, onStep: (o) => setStatus((s) => ({ ...s, [key(o)]: o })) })
    if (prog) setRows(await readApprovals(publicClient, wallet.account, prog.pairs, DOCUMENTED_SPENDERS))
    setBusy(false)
  }

  const risky = (rows ?? []).filter((r) => r.risks.length > 0)
  const pct = prog && prog.total > 0n ? Number((prog.done * 1000n) / prog.total) / 10 : 0
  const scanning = phase === 'scan' || phase === 'read'

  return (
    <Page title="Approvals" status="Live (beta)" lede="See which contracts can move your tokens, and revoke any of them from your own wallet.">
      {!owner ? (
        <Win title="Connect a wallet" right="not connected">
          <div className="pad empty">
            <Illo k="wallet" /><h2>Check the wallet you want to protect</h2>
            <p>Approvals reads the allowances this wallet has granted to any token, then lets you revoke them. Connecting only reads your address. Nothing is sent until you confirm a revoke in your wallet.</p>
            <div className="btnrow">
              <Button disabled={!hasWallet()} onClick={() => void connectWallet().then(setWallet).catch((e: Error) => setErr(e.message))}>{hasWallet() ? 'Connect wallet' : 'No browser wallet found'}</Button>
            </div>
            <div className="btnrow">
              <Pasteable set={(v) => setWatch(v.trim())}><input className="filter wide" value={watch} onChange={(e) => setWatch(e.target.value.trim())} placeholder="Or paste an address" spellCheck={false} /></Pasteable>
            </div>
            {err && <p className="err">{err}</p>}
          </div>
        </Win>
      ) : (
        <>
          <StatRow cols="1fr 1fr 1fr">
            <Stat wide label="Active approvals" value={rows ? rows.length : 'Not scanned'} sub={owner ? `${short(owner)}${mine ? ', connected' : ', read only'}` : undefined} />
            <Stat label="Risky" value={rows ? risky.length : 'Not scanned'} sub="Unlimited or unknown spender" />
            <Stat label="Status" value={{ idle: 'Idle', scan: 'Scanning', read: 'Reading', done: 'Up to date', error: 'Stopped' }[phase]} sub={prog?.retries ? `${prog.retries} RPC retries` : undefined} />
          </StatRow>
          {scanning && <div className="prog" aria-label="Scan progress"><i style={{ width: `${pct}%` }} /></div>}
          {err && <div className="callout err"><span>Scan stopped: {err}</span><Button variant="ghost" onClick={() => void scan(false)}>Resume</Button></div>}
          <Win title="Allowances" right={rows ? `${rows.length} found` : 'reading'}>
            {rows && rows.length === 0 ? (
              <div className="pad empty"><h2>No active approvals found</h2><p>Nothing in the blocks scanned lets another contract move this wallet's tokens. Scan a longer range to look further back.</p></div>
            ) : (
              <Table head={[{ label: 'Token', w: '16%' }, { label: 'Spender', w: '30%' }, { label: 'Allowance', right: true, w: '18%' }, { label: 'Risk', w: '16%' }, { label: '', right: true, w: '20%' }]}>
                {(rows ?? []).map((r) => {
                  const st = status[key(r)]
                  return (
                    <tr key={key(r)}>
                      <td data-l="Token" className="m"><a href={`${EXPLORER}/address/${r.token}`}>{r.symbol}</a></td>
                      <td data-l="Spender" className="m"><a href={`${EXPLORER}/address/${r.spender}`}>{r.label ?? short(r.spender)}</a></td>
                      <td data-l="Allowance" className="r m">{amount(r)}</td>
                      <td data-l="Risk">{r.risks.length ? r.risks.map((x) => <Badge key={x} on>{x}</Badge>) : <span className="dim">None flagged</span>}</td>
                      <td data-l="" className="r">
                        {st?.status === 'sending' ? <span className="dim">Confirm in wallet</span>
                          : st?.status === 'confirmed' ? <a className="ok-in" href={`${EXPLORER}/tx/${st.hash}`}>Revoked</a>
                          : <><Button variant="ghost" disabled={!mine || busy} onClick={() => void revoke([r])}>{st?.status === 'failed' ? 'Retry' : 'Revoke'}</Button>{st?.status === 'failed' && <p className="err">{st.error}</p>}</>}
                      </td>
                    </tr>
                  )
                })}
              </Table>
            )}
            {risky.length > 0 && mine && (
              <div className="pad">
                {!confirm ? (
                  <Button disabled={busy} onClick={() => setConfirm(true)}>Revoke all risky ({risky.length})</Button>
                ) : (
                  <div className="callout">
                    <span>This sends {risky.length} transactions, one at a time, each approve(spender, 0). You confirm each in your wallet and pay gas for each. Revoking does not undo past transfers.</span>
                    <span className="btnrow"><Button disabled={busy} onClick={() => void revoke(risky)}>Confirm and revoke</Button><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button></span>
                  </div>
                )}
              </div>
            )}
            {!mine && rows && <p className="note" style={{ padding: '0 16px 14px' }}>Connect this wallet to revoke. A read-only view cannot send transactions.</p>}
          </Win>
          <div className="btnrow">
            <select className="filter" value={depth} onChange={(e) => setDepth(e.target.value)} aria-label="Scan depth">{DEPTHS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <Button variant="ghost" disabled={scanning} onClick={() => void scan(true)}>Rescan from scratch</Button>
            <Button variant="ghost" disabled={scanning} onClick={() => void scan(false)}>Check for new approvals</Button>
            {!wallet && <Button variant="ghost" onClick={() => setWatch('')}>Change address</Button>}
          </div>
        </>
      )}
      <p className="note">Allowances are found from Approval events, fetched through this site, and read again on chain before they are shown. Approvals outside the blocks scanned are not listed, so scan further back to look deeper.</p>
    </Page>
  )
}
