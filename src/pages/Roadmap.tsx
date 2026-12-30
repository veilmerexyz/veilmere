import { Link, Page, Win } from '../ui.tsx'

type RoadStatus = 'Live' | 'In build' | 'Planned' | 'In research'
interface Row { name: string; status: RoadStatus; line: string; to?: string }

/** One list for the Roadmap page and the Home summary. Live means it works on the public site today. No dates. */
export const ROWS: Row[] = [
  { name: 'Reveal', status: 'Live', to: '/reveal', line: 'Holdings, first source, labeled links and an exposure score. Share it as an image.' },
  { name: 'Receive, Account, Send', status: 'Live', to: '/receive', line: 'Invoice links, one combined balance across one-time addresses, sweep, and pay to a link. Not yet tested with a live wallet.' },
  { name: 'Pay pages', status: 'Live', to: '/send', line: 'Pay any wallet that published a meta-address, at veilmere.xyz/pay/ and its address.' },
  { name: 'View key', status: 'Live', to: '/view', line: 'Read-only access for an accountant or a team, with a CSV of every payment.' },
  { name: 'Track', status: 'Live', to: '/track', line: 'A wallet list in your browser, balance changes and notifications.' },
  { name: 'Approvals', status: 'Live', to: '/approvals', line: 'Scan the allowances of a connected wallet, flag risky ones, revoke one or all.' },
  { name: 'Payroll and Contacts', status: 'Live', to: '/payroll', line: 'Pay many recipients from a CSV and keep an encrypted address book.' },
  { name: 'Portfolio, Key Vault, Agents', status: 'Live', to: '/portfolio', line: 'A combined value view, key splitting into shares, and an MCP tool for agent payments.' },
  { name: 'Pre-send check', status: 'Live', to: '/send', line: 'Before Send and Payroll: link risk from Reveal data and a warning for lookalike addresses.' },
  { name: 'Free API and MCP', status: 'Live', to: '/api', line: 'Read-only endpoints and an MCP server on the same code as the site. Rate limited.' },
  { name: 'Swap into a one-time address', status: 'In build', line: 'Swap so the output lands on a one-time address, with BNB for its gas in the same transaction.' },
  { name: 'Prove', status: 'In build', line: 'Prove a fact about a holding without sharing the address.' },
  { name: 'Spend without sweeping', status: 'Planned', line: 'Pay or swap straight from a one-time address, so the funds never touch a wallet known as yours.' },
  { name: 'Gas from the payer', status: 'Planned', line: 'A pay link can ask for a little extra BNB in the same payment, so the one-time address has gas that does not trace back to you.' },
  { name: 'Meta-address rotation', status: 'Planned', line: 'Publish a new meta-address. Old payments are still found; new ones use new keys, so an old view key sees only the old ones.' },
  { name: 'Private RPC mode', status: 'Planned', line: 'The public RPC sees your IP and the addresses you check. Use your own RPC instead, with notes for Tor.' },
  { name: 'Observer view', status: 'Planned', line: 'Before a sweep, see what the public will be able to link, and to what.' },
  { name: 'Privacy score with steps', status: 'Planned', line: 'A checklist that raises your score as you take each step.' },
  { name: 'Gas leak check', status: 'Planned', line: 'Warn when the gas for a one-time address comes from a wallet that links back to you.' },
  { name: 'Scheduled sweep', status: 'Planned', line: 'Sweep at random times in random amounts, run in your browser.' },
  { name: 'Random delay for Send and Payroll', status: 'Planned', line: 'Spread payments over time so they do not land in one block.' },
  { name: 'Amount splitting and compartments', status: 'Planned', line: 'Split amounts and keep separate groups of addresses apart.' },
  { name: 'Exposure monitor', status: 'Planned', line: 'Watch your own addresses for new links, address poisoning and dust.' },
  { name: 'Exact-amount approvals', status: 'Planned', line: 'Replace an unlimited allowance with one for the amount you need.' },
  { name: 'Fresh wallet for sweeps', status: 'Planned', line: 'Make a new destination wallet in your browser, with a key backup. Design first.' },
  { name: 'Labels and scoped view keys', status: 'Planned', line: 'A label per pay link, and a view key that sees one label only. Design first.' },
  { name: 'Payment alerts', status: 'Planned', line: 'A browser notice when a payment arrives. No address stored on a server.' },
  { name: 'Holder access', status: 'Planned', line: 'Higher limits for VME holders. The core privacy tools stay free.' },
  { name: 'Assistant', status: 'Planned', line: 'Answers from the docs. It never takes an address, a hash or an amount, and never sends a transaction.' },
  { name: 'Bridge into a one-time address', status: 'In research', line: 'The canonical bridge accepts a different destination. Not built.' },
  { name: 'Recurring payments', status: 'In research', line: 'Pay the same person on a schedule, each time to a new address.' },
  { name: 'Private Transfer', status: 'In research', line: 'Zero-knowledge transfers of tokens.' },
]

const ORDER: RoadStatus[] = ['Live', 'In build', 'Planned', 'In research']
const NOTE: Record<RoadStatus, string> = {
  Live: 'Works on the public site today.',
  'In build': 'Being built and tested. Not on the site yet.',
  Planned: 'Decided, not started.',
  'In research': 'Not decided. We are checking whether it can be done well.',
}

export function Roadmap() {
  return (
    <Page title="Roadmap" status="Live" lede="What works today, what is being built, and what is still being studied. No dates.">
      <div className="rm">
      {ORDER.map((s) => {
        const rows = ROWS.filter((r) => r.status === s)
        return (
          <Win key={s} title={s} right={NOTE[s]}>
            <div className="tw rm-t">
              <table>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.name}>
                      <td className="rm-n">{r.to ? <Link to={r.to}>{r.name}</Link> : r.name}</td>
                      <td className="dim">{r.line}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Win>
        )
      })}
      </div>
    </Page>
  )
}
