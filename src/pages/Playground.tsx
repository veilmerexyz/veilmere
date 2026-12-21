import { useState } from 'react'
import { Win } from '../ui.tsx'

const ENDPOINTS = [
  { id: 'reveal', label: 'GET /reveal/{address}', path: (p: string) => `/reveal/${p}`, ph: '0x address', def: '0xCa02619C6BD483f976ba8b27c2563B1C17ba3D5E' },
  { id: 'holders', label: 'GET /holders/{token}', path: (p: string) => `/holders/${p}?limit=5`, ph: 'stock token contract', def: '0x232B8ed6377BE97813853B0Ac104c4Cda8378d1B' },
  { id: 'tokens', label: 'GET /tokens', path: () => '/tokens', ph: '', def: '' },
  { id: 'stats', label: 'GET /stats', path: () => '/stats', ph: '', def: '' },
]
const TOOLS: Record<string, string> = {
  reveal_address: '{"address":"0xCa02619C6BD483f976ba8b27c2563B1C17ba3D5E"}',
  token_holders: '{"token":"0x232B8ed6377BE97813853B0Ac104c4Cda8378d1B","limit":5}',
  list_tokens: '{}',
}

function Out({ out }: { out: { status: string; ms: number; body: string } | null }) {
  if (!out) return null
  const cut = out.body.length > 6000
  return (
    <>
      <div className="note" style={{ margin: '8px 0 0' }}>{out.status} in {out.ms} ms{cut ? ', output cut at 6000 characters' : ''}</div>
      <pre style={{ maxHeight: 360, overflow: 'auto', marginTop: 6 }}>{cut ? out.body.slice(0, 6000) + '\n...' : out.body}</pre>
    </>
  )
}

export function Playground() {
  const [ep, setEp] = useState(ENDPOINTS[3])
  const [param, setParam] = useState('')
  const [out, setOut] = useState<{ status: string; ms: number; body: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [tool, setTool] = useState('list_tokens')
  const [args, setArgs] = useState(TOOLS.list_tokens)
  const [mout, setMout] = useState<{ status: string; ms: number; body: string } | null>(null)
  const [mbusy, setMbusy] = useState(false)

  async function run(url: string, init: RequestInit | undefined, set: typeof setOut, busySet: (b: boolean) => void) {
    busySet(true)
    set(null)
    const t0 = performance.now()
    try {
      const res = await fetch(url, init)
      const j = await res.json().catch(() => ({}))
      set({ status: `${res.status}`, ms: Math.round(performance.now() - t0), body: JSON.stringify(j, null, 2) })
    } catch (e) {
      set({ status: 'network error', ms: Math.round(performance.now() - t0), body: String(e) })
    } finally {
      busySet(false)
    }
  }

  return (
    <>
      <h2>Try the API</h2>
      <Win title="Live requests" right="real responses, counts toward your rate limit">
        <div className="pad">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={ep.id}
              onChange={(e) => {
                const n = ENDPOINTS.find((x) => x.id === e.target.value)!
                setEp(n)
                setParam(n.def)
              }}
              className="filter"
              style={{ width: 220, padding: '8px 10px' }}
              aria-label="Endpoint"
            >
              {ENDPOINTS.map((x) => <option key={x.id} value={x.id} style={{ background: '#111113' }}>{x.label}</option>)}
            </select>
            {ep.ph && <input className="filter" style={{ flex: 1, minWidth: 260, padding: '8px 10px' }} value={param} onChange={(e) => setParam(e.target.value)} placeholder={ep.ph} spellCheck={false} aria-label="Parameter" />}
            <button disabled={busy || (!!ep.ph && !param.trim())} style={{ height: 34 }} onClick={() => void run(ep.path(param.trim()), undefined, setOut, setBusy)}>{busy ? 'Running' : 'Send'}</button>
          </div>
          <Out out={out} />
        </div>
      </Win>
      <h2>Try the MCP</h2>
      <Win title="tools/call" right="JSON-RPC over HTTP at /mcp">
        <div className="pad">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={tool}
              onChange={(e) => {
                setTool(e.target.value)
                setArgs(TOOLS[e.target.value])
              }}
              className="filter"
              style={{ width: 220, padding: '8px 10px' }}
              aria-label="Tool"
            >
              {Object.keys(TOOLS).map((t) => <option key={t} value={t} style={{ background: '#111113' }}>{t}</option>)}
            </select>
            <input className="filter" style={{ flex: 1, minWidth: 260, padding: '8px 10px' }} value={args} onChange={(e) => setArgs(e.target.value)} spellCheck={false} aria-label="Arguments JSON" />
            <button
              disabled={mbusy}
              style={{ height: 34 }}
              onClick={() => {
                let parsed: unknown
                try {
                  parsed = JSON.parse(args)
                } catch {
                  setMout({ status: 'invalid JSON', ms: 0, body: 'Arguments must be a JSON object.' })
                  return
                }
                void run('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: parsed } }) }, setMout, setMbusy)
              }}
            >
              {mbusy ? 'Running' : 'Call'}
            </button>
          </div>
          <Out out={mout} />
        </div>
      </Win>
    </>
  )
}
