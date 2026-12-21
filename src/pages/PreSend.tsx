import { useEffect, useState } from 'react'
import type { Hex } from 'viem'
import { linkCheck, type LinkCheck } from '../../core/linkcheck.ts'
import { checkDestination, recentCounterparties, type Known, type PoisonWarning } from '../../core/poison.ts'
import type { RevealResult } from '../../core/reveal.ts'
import { useContacts } from '../contactStore.ts'
import { api } from '../lib.ts'
import { countSent, sentList } from '../sentLog.ts'
import { Badge, Card as Win } from '../kit.tsx'
import { publicClient } from '../wallet.ts'

const LABEL = { low: 'Low risk', medium: 'Medium risk', high: 'High risk' } as const

/** Shown before signing. `dests` are the recipients as typed: meta-addresses or 0x addresses. */
export function PreSend({ payer, dests, recipientMain }: { payer: string; dests: string[]; recipientMain?: string | null }) {
  const contacts = useContacts()
  const [check, setCheck] = useState<LinkCheck | null>(null)
  const [warn, setWarn] = useState<PoisonWarning[]>([])
  const [note, setNote] = useState('')
  const key = dests.join('|')

  useEffect(() => {
    let live = true
    setCheck(null); setWarn([]); setNote('')
    ;(async () => {
      const read = (a: string) => api<RevealResult>(`/reveal/${a}`).catch(() => null)
      const [pr, rm] = await Promise.all([read(payer), recipientMain ? read(recipientMain) : Promise.resolve(null)])
      const prior = Math.max(0, ...dests.map((d) => countSent(d)))
      if (live) setCheck(linkCheck({ payer, payerReveal: pr, recipientMain: recipientMain ? rm : undefined, priorSendsToRecipient: prior }))
      const known: Known[] = [...sentList().map((value) => ({ value, why: 'sent' as const })), ...(contacts ?? []).map((c) => ({ value: c.meta, why: 'contact' as const }))]
      try {
        const head = await publicClient.getBlockNumber({ cacheTime: 0 })
        known.push(...(await recentCounterparties(publicClient, payer as Hex, head > 300_000n ? head - 300_000n : 0n, head)))
      } catch {
        if (live) setNote('Recent transfers could not be read from the RPC, so the zero-value transfer check was skipped.')
      }
      if (live) setWarn(dests.flatMap((d) => checkDestination(d, known)).filter((w, i, a) => a.findIndex((x) => x.message === w.message) === i))
    })()
    return () => { live = false }
  }, [payer, key, recipientMain, contacts]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Win title="Before you send" right={check ? <Badge on={check.level !== 'low'}>{LABEL[check.level]}</Badge> : 'checking'}>
      <div className="pad pre-send">
        {!check ? <p className="note">Reading public data for the paying wallet.</p> : (
          <>
            <h3>Why {LABEL[check.level].toLowerCase()}</h3>
            <ul className="plain">{check.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            <h3>What becomes connected</h3>
            <ul className="plain">{check.connects.map((r) => <li key={r}>{r}</li>)}</ul>
            {check.level !== 'low' && <><h3>Safer route</h3><ul className="plain">{check.alternatives.map((r) => <li key={r}>{r}</li>)}</ul></>}
            {warn.length > 0 && <div className="callout err"><span><b>Check the address.</b> {warn.map((w) => w.message).join(' ')}</span></div>}
            {note && <p className="note">{note}</p>}
            <p className="note">{check.limits.join(' ')}</p>
          </>
        )}
      </div>
    </Win>
  )
}
