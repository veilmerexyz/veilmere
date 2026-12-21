import { Page, type Status } from '../ui.tsx'

interface Entry {
  module: string
  status: Status
  changes: string[]
  limits?: string
}

// Newest first. Only what exists and was tested. No dates.
const LOG: Entry[] = [
  {
    module: 'View key',
    status: 'Live (beta)',
    changes: [
      'Account makes a view key: the viewing key and the public half of the spending key. It finds payments and cannot move funds.',
      'The View key page opens an account read only, for an accountant or a team. Nothing is saved after the tab closes.',
      'Account and View key export every payment as CSV.',
    ],
    limits: 'A view key cannot be revoked. It shows all past and future payments to those keys. Tested with unit tests, not yet with a live account.',
  },
  {
    module: 'Pay pages',
    status: 'Live (beta)',
    changes: [
      'Every wallet that published a meta-address in the ERC-6538 registry can be paid at veilmere.xyz/pay/ followed by its address.',
      'The page reads the registry in your browser and sends to a new one-time address. No server stores anything for it.',
      'Receive shows your pay page once the registry holds your meta-address.',
    ],
    limits: 'The registry entry is public and links the registering wallet to its meta-address. The payer, amount and hashes stay public. The page address reaches the site host like any URL. Not yet tested with a live wallet.',
  },
  {
    module: 'Actions: Approvals, Payroll, Contacts, Vault, Agents',
    status: 'Live (beta)',
    changes: [
      'Approvals scans a connected wallet, flags unlimited and unknown-spender allowances, and revokes one or all risky rows.',
      'Payroll pays many stealth recipients from a CSV. Contacts keeps an encrypted address book. Portfolio adds up your one-time addresses.',
      'Key Vault splits your keys into shares. The MCP tool create_receive_address lets an agent pay a one-time address.',
      'Send and Payroll show a link risk check and warn about lookalike addresses before you sign.',
    ],
    limits: 'Tested on a local EVM and with unit tests. Not tested with a live wallet in a browser. The pre-send check is an inference from Reveal data.',
  },
  {
    module: 'Track and Approvals',
    status: 'Live',
    changes: [
      'Track: a wallet list in your browser with stock value, balance-change log, notifications, export and import.',
      'Approvals: active allowances on stock tokens, USDG and WETH against known spenders, with Revoke signed in your wallet.',
      'API and MCP: GET /approvals/{address}, tools wallet_assets and approvals. Both read only.',
    ],
    limits: 'Approvals checks known spenders plus the ones you add. Other ERC-20 tokens in Reveal need a Blockscout key on the server. The top 50 by value are listed, and unpriced tokens may be impostors.',
  },
  {
    module: 'Receive, Account and Send',
    status: 'Live (beta)',
    changes: [
      'Receive makes keys and an invoice link. Account scans for payments, shows one combined balance and sweeps. Send pays a link or a meta-address. Keys never leave the page.',
      'Account scan resumes after rate limits and shrinks its block range when the RPC refuses a large one.',
      'Uses the canonical ERC-5564 announcer and ERC-6538 registry already on Robinhood Chain.',
      'Password-encrypted key backup (PBKDF2 and AES-GCM, WebCrypto).',
    ],
    limits: 'Tested on a local copy of the chain. Not tested on a testnet or with a live wallet. Gas for a sweep must come from a source unrelated to your main wallet.',
  },
  {
    module: 'Reveal',
    status: 'Live',
    changes: [
      'Quick result first, then first source and links fill in for up to 60 seconds.',
      'Compare two addresses. Batch up to 20 addresses with CSV export.',
      'Exposure fixes: one step per score factor, with what it does not fix.',
    ],
    limits: 'First source depends on log queries to the public RPC, which rate limits. Coverage notes on each result say what was skipped.',
  },
  {
    module: 'Read the chain',
    status: 'Live',
    changes: ['Token pages show top holders, share of supply, top 10 share and a concentration index.'],
    limits: 'Holder lists exist only for tokens whose snapshot finished.',
  },
  {
    module: 'API and MCP',
    status: 'Live',
    changes: ['Added /batch-reveal and four MCP tools: batch_reveal, compare_addresses, exposure_fixes, token_concentration. All read-only.'],
  },
  {
    module: 'Holder access',
    status: 'In development',
    changes: ['Sign-in by wallet signature, tiers by share of MERE supply, limits enforced on the server.'],
    limits: 'Off until the MERE contract address is set.',
  },
  { module: 'Prove', status: 'In development', changes: [] },
  { module: 'Private Transfer', status: 'In research', changes: [] },
]

export function Changelog() {
  return (
    <Page title="Changelog" status="Live" lede="Changes by module, with the state of each module and its known limits.">
      <div className="cl-rail">
      {LOG.map((e) => (
        <section key={e.module} className="cl-card" data-s={e.status}>
          <h3 className="cl-h">
            {e.module} <span className="tag">{e.status}</span>
          </h3>
          {e.changes.length > 0 ? <ul className="plain">{e.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="note">Nothing shipped.</p>}
          {e.limits && <p className="note">Limits: {e.limits}</p>}
        </section>
      ))}
      </div>
    </Page>
  )
}
