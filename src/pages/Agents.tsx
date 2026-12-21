import { useState } from 'react'
import { parseEther } from 'viem'
import { SITE_URL } from '../site.ts'
import { Link, Page } from '../ui.tsx'
import { Button, Card as Win, Field } from '../kit.tsx'

const STEPS: [string, string][] = [
  ['Share a link', 'You publish your Veilmere link or meta-address. Both are public by design.'],
  ['Agent asks for an address', 'The agent calls create_receive_address with your link and an amount. The server derives a one-time address and keeps nothing.'],
  ['Agent pays and announces', 'The agent wallet sends to that address, then calls announce on the ERC-5564 announcer with the returned data.'],
  ['You find it in Account', 'Your viewing key finds the payment. It is marked Agent, and you sweep it like any other.'],
]

export function AgentsPage() {
  const [rec, setRec] = useState('')
  const [amt, setAmt] = useState('0.001')
  const [out, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true); setOut('')
    try {
      const r = await fetch('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'create_receive_address', arguments: { recipient: rec.trim(), amount: parseEther(amt || '0').toString() } } }) })
      const j = (await r.json()) as { result?: { content: { text: string }[] } }
      setOut(JSON.stringify(JSON.parse(j.result?.content[0].text ?? '{}'), null, 2))
    } catch (e) {
      setOut(`Request failed: ${(e as Error).message.split('\n')[0]}`)
    }
    setBusy(false)
  }
  return (
    <Page title="Agents" status="Live (beta)" lede="Let an AI agent pay you privately. The agent gets a one-time address from your public link, pays it from its own wallet, and you find the payment in Account.">
      <ol className="ex-steps">{STEPS.map(([t, d], i) => <li key={t}><i>{i + 1}</i><b>{t}</b><span>{d}</span></li>)}</ol>
      <Win title="Connect an agent" right="MCP over HTTP">
        <div className="pad">
          <p className="note">Any MCP client with HTTP transport can use the tool. For Claude Code:</p>
          <pre>{`claude mcp add --transport http veilmere ${SITE_URL}/mcp`}</pre>
          <p className="note">The tool is create_receive_address. It takes the recipient link or meta-address and an amount in base units, and returns the one-time address, the ephemeral key, the view tag and the announcement metadata. Full list in <Link to="/api">API and MCP</Link>.</p>
        </div>
      </Win>
      <Win title="Try it" right="the server sees only the public link">
        <div className="pad form">
          <Field label="Your pay link or meta-address"><input className="filter wide" value={rec} onChange={(e) => setRec(e.target.value)} placeholder="st:eth:0x... or https://.../pay#..." spellCheck={false} /></Field>
          <Field label="Amount in ETH"><input className="filter wide" value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" /></Field>
          <div className="btnrow"><Button disabled={busy || !rec.trim()} onClick={() => void run()}>{busy ? 'Deriving' : 'Make an address'}</Button></div>
          {out && <pre>{out}</pre>}
        </div>
      </Win>
      <p className="note">The tool holds no key and never sees your private keys. The announcement carries a public marker that says the payment came from an agent tool. An agent should pay a small amount first.</p>
    </Page>
  )
}
