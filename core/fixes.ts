import type { Factor } from './reveal.ts'

export interface Fix {
  factor: string
  points: number
  step: string
  limit: string
  action?: { label: string; to: string }
}

// One concrete step per scored factor. Each says what it does not fix.
const STEALTH = { label: 'Create a stealth identity', to: '/receive' }
const ONE_TIME = { label: 'Receive at one-time addresses', to: '/receive' }
const BY_FACTOR: Record<string, { step: string; limit: string; action?: { label: string; to: string } }> = {
  'Stock token holdings readable': {
    step: 'Hold stock tokens in one-time addresses instead of your main address, and keep one address per purpose.',
    limit: 'Whoever sees a token at that address still sees it. This only separates it from your main address.',
    action: STEALTH,
  },
  'Several positions visible': {
    step: 'Split positions across addresses so no single address shows your whole book.',
    limit: 'Moving tokens between your own addresses is a public transfer and can link them.',
    action: STEALTH,
  },
  'Position size visible': {
    step: 'Keep large positions away from the address you use for everyday activity.',
    limit: 'The size is public wherever the tokens sit.',
    action: STEALTH,
  },
  'First source is a wallet': {
    step: 'Fund new addresses from an exchange withdrawal or another unrelated source, not from your main wallet.',
    limit: 'The exchange sees the link. On-chain observers do not.',
    action: ONE_TIME,
  },
  'First source is a known entity': {
    step: 'A labeled source such as an exchange or gateway reveals little by itself. No action needed unless it ties to you off-chain.',
    limit: 'Your account at that entity may identify you to them.',
  },
  'First source is a contract': {
    step: 'Check what the contract is. A personal vault or multisig points back to you; a public router does not.',
    limit: 'Unlabeled here only means it is not on the free label list.',
  },
  'First source is a mint': {
    step: 'No action. Minted tokens carry no counterparty.',
    limit: 'The mint transaction is still public.',
  },
  'Linked to a labeled address': {
    step: 'Avoid sending from this address to your other addresses, and avoid reusing it with services you also use elsewhere.',
    limit: 'Past transfers cannot be removed.',
  },
  'Long activity trail': {
    step: 'Retire this address for new activity and start a fresh one for new positions.',
    limit: 'The old trail stays public.',
    action: ONE_TIME,
  },
  'Activity trail': {
    step: 'Use a fresh address for new positions before the trail grows.',
    limit: 'The existing transactions stay public.',
    action: ONE_TIME,
  },
}

export function fixesFor(factors: Factor[]): Fix[] {
  return factors
    .filter((f) => BY_FACTOR[f.label])
    .sort((a, b) => b.points - a.points)
    .map((f) => ({ factor: f.label, points: f.points, ...BY_FACTOR[f.label] }))
}
