// Pre-send link check. Says what a payment makes publicly connected and how readable the payer already is.
// It uses Reveal data only, so it is an inference from public chain data, not a guarantee in either direction.
import { compare } from './compare.ts'
import type { RevealResult } from './reveal.ts'

export type Level = 'low' | 'medium' | 'high'
export interface LinkCheck {
  level: Level
  reasons: string[]
  connects: string[] // what becomes publicly connected by this payment
  alternatives: string[]
  limits: string[]
}

const rank: Record<Level, number> = { low: 0, medium: 1, high: 2 }
const worst = (a: Level, b: Level): Level => (rank[b] > rank[a] ? b : a)

export function linkCheck(p: {
  payer: string
  payerReveal: RevealResult | null // null when Reveal could not be read
  recipientMain?: RevealResult | null // set only when the recipient's main wallet is known, e.g. a registered address
  priorSendsToRecipient?: number // sends from this browser to the same meta-address
}): LinkCheck {
  let level: Level = 'low'
  const reasons: string[] = []
  const r = p.payerReveal
  const connects = [
    `Payer ${p.payer} to a new one-time address made for this payment: this transfer is public.`,
    `The same payer address in an announcement on the ERC-5564 announcer.`,
  ]
  if (!r) {
    reasons.push('Reveal could not read the paying wallet, so its exposure is unknown.')
    level = worst(level, 'medium')
  } else {
    if (r.score.value >= 60) {
      level = worst(level, 'medium')
      reasons.push(`The paying wallet is easy to read (exposure score ${r.score.value} of 100), so this payment is tied to a wallet with a readable profile.`)
    }
    if (r.firstSource?.kind === 'wallet') {
      connects.push(`Its first funds came from another wallet (${r.firstSource.from}), which links this payer to that wallet.`)
    } else if (r.firstSource?.kind === 'known' && r.firstSource.label) connects.push(`Its first funds came from ${r.firstSource.label}.`)
  }
  if (p.recipientMain && r) {
    const c = compare(r, p.recipientMain)
    if (c.directLink) {
      level = 'high'
      reasons.push('The paying wallet and the recipient wallet already have a direct transfer between them. The one-time address does not hide that history.')
    }
    if (c.sameFirstSource) {
      level = 'high'
      reasons.push(`Both wallets were first funded by ${c.sameFirstSource.label ?? c.sameFirstSource.from}.`)
    }
    if (c.sharedLinks.length > 0) {
      level = worst(level, 'medium')
      reasons.push(`Both wallets share ${c.sharedLinks.length} known counterpart${c.sharedLinks.length === 1 ? 'y' : 'ies'}: ${c.sharedLinks.slice(0, 3).map((l) => l.label).join(', ')}.`)
    }
  }
  if ((p.priorSendsToRecipient ?? 0) > 0) {
    level = worst(level, 'medium')
    reasons.push(`You have already paid this recipient ${p.priorSendsToRecipient} time${p.priorSendsToRecipient === 1 ? '' : 's'} from this browser. Each goes to a new address, but the same payer and timing can be matched.`)
  }
  if (reasons.length === 0) reasons.push('No link found between the paying wallet and the recipient in the data Reveal reads.')
  const alternatives = ['Pay from a wallet that has no history with the recipient, funded from an exchange withdrawal.', 'Use a one-time address as the payer: receive to a stealth identity first, sweep to a new wallet, then pay from it.']
  if (level === 'low') alternatives.length = 1
  const limits = [
    'Based on what Reveal can read: first funding source, labeled counterparties and the token holdings it checks. Other links can exist.',
    p.recipientMain ? 'The recipient wallet was checked.' : 'The recipient main wallet is unknown for a pay link, so shared history with it cannot be checked.',
    'Low means nothing was found, not that nothing exists. The payer, amount and transaction hashes are public either way.',
  ]
  return { level, reasons, connects, alternatives, limits }
}
