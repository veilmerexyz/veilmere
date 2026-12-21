import { holdersCached, revealCached } from './service.ts'
import { publicView, resolveHandle, type KV } from './handles.ts'
import { stockTokens } from './tokens.ts'
import { BadInput } from './reveal.ts'
import { NoSnapshot } from './holders.ts'
import { json } from './handler.ts'
import { BodyError, isObject, readJson } from './http.ts'
import { compare } from './compare.ts'
import { concentration } from './concentration.ts'
import { fixesFor } from './fixes.ts'
import { ACCESS } from './access.ts'
import { approvalsFor } from './approvals.ts'
import { parsePayHash } from './paylink.ts'
import { deriveStealth } from './stealth.ts'
import { ANNOUNCER, SCHEME_ID, buildMetadata } from './shield.ts'

const TOOLS = [
  {
    name: 'reveal_address',
    description:
      'What a public address exposes on Robinhood Chain: stock token holdings with value, first observed source of funds, links to labeled addresses, exposure score and coverage limits.',
    inputSchema: { type: 'object', properties: { address: { type: 'string', description: '0x address' } }, required: ['address'] },
  },
  {
    name: 'token_holders',
    description: 'Largest holders of one Robinhood stock token with balance, value and label. Needs the token contract address.',
    inputSchema: {
      type: 'object',
      properties: { token: { type: 'string', description: 'Stock token contract address' }, limit: { type: 'number' } },
      required: ['token'],
    },
  },
  {
    name: 'batch_reveal',
    description: `Quick holdings, stock value and score for up to ${ACCESS.limits.public.batchReveal} addresses. No first source or links.`,
    inputSchema: { type: 'object', properties: { addresses: { type: 'array', items: { type: 'string' } } }, required: ['addresses'] },
  },
  {
    name: 'compare_addresses',
    description: 'What two addresses share: tokens, first source of funds, known counterparties, direct link.',
    inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] },
  },
  {
    name: 'exposure_fixes',
    description: 'For one address, the concrete steps that reduce each factor in its exposure score, with what each step does not fix.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' } }, required: ['address'] },
  },
  {
    name: 'token_concentration',
    description: 'Top holder share, top 10 share and a concentration index for one stock token, from the holder snapshot.',
    inputSchema: { type: 'object', properties: { token: { type: 'string', description: 'Stock token contract address' } }, required: ['token'] },
  },
  {
    name: 'wallet_assets',
    description: 'Assets at an address: ETH, USDG, WETH, stock tokens with value, and other ERC-20 tokens when the server has a Blockscout key. Coverage notes say what was not read.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' } }, required: ['address'] },
  },
  {
    name: 'approvals',
    description: 'Active allowances of an address on stock tokens, USDG and WETH against known spenders plus any extra spender addresses. Read only: it cannot revoke.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' }, spenders: { type: 'array', items: { type: 'string' } } }, required: ['address'] },
  },
  {
    name: 'resolve_handle',
    description: 'Resolve a Veilmere handle to its public meta-address, display label and pay link. Read only. The signer wallet is never returned.',
    inputSchema: { type: 'object', properties: { handle: { type: 'string', description: 'Handle with or without @' } }, required: ['handle'] },
  },
  {
    name: 'create_receive_address',
    description:
      'Make a one-time receiving address for a recipient from their PUBLIC meta-address or pay link. Returns the address to pay and the announcement the payer must publish so the recipient can find it. The server holds no recipient key, derives nothing it can spend, and keeps nothing. The payment itself is made by the agent wallet; this tool sends nothing.',
    inputSchema: {
      type: 'object',
      properties: {
        recipient: { type: 'string', description: 'Meta-address (st:eth:0x...) or a Veilmere pay link' },
        token: { type: 'string', description: 'ERC-20 contract address, or omit for ETH' },
        amount: { type: 'string', description: 'Amount in base units (wei for ETH). Recorded in the announcement.' },
      },
      required: ['recipient', 'amount'],
    },
  },
  { name: 'list_tokens', description: 'Stock tokens on Robinhood Chain with symbol, name and contract address.', inputSchema: { type: 'object', properties: {} } },
]

interface RpcMsg {
  jsonrpc: '2.0'
  id?: number | string | null
  method: string
  params?: { name?: string; arguments?: Record<string, unknown> }
}

const text = (v: unknown, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(v) }], isError })

async function runTool(name: string, args: Record<string, unknown>, origin: string, kv: KV) {
  try {
    if (name === 'create_receive_address') {
      const r = String(args.recipient ?? '').trim()
      const link = parsePayHash(r.includes('#') ? r.slice(r.indexOf('#')) : r)
      if (!link) throw new BadInput('recipient must be a meta-address (st:eth:0x...) or a pay link')
      const token = args.token ? String(args.token) : null
      if (token && !/^0x[0-9a-fA-F]{40}$/.test(token)) throw new BadInput('token must be a 0x contract address')
      if (!/^\d+$/.test(String(args.amount ?? '')) || BigInt(String(args.amount)) <= 0n) throw new BadInput('amount must be a positive integer in base units')
      const pay = deriveStealth(link.meta)
      return text({
        stealthAddress: pay.stealthAddress,
        ephemeralPublicKey: pay.ephemeralPublicKey,
        viewTag: pay.viewTag,
        announcer: ANNOUNCER,
        schemeId: String(SCHEME_ID),
        metadata: buildMetadata(pay.viewTag, token, BigInt(String(args.amount)), true),
        steps: [
          token ? `1. From the agent wallet, call transfer(stealthAddress, amount) on ${token}.` : '1. From the agent wallet, send the amount in ETH to stealthAddress.',
          '2. Call announce(schemeId, stealthAddress, ephemeralPublicKey, metadata) on the announcer address.',
          'The recipient finds it with their viewing key. The transfer, the amount and the paying wallet stay public.',
        ],
        notes: ['The metadata carries a public AGNT marker so the recipient can see the payment came from an agent tool.', 'Use each result once. A second payment needs a new call.'],
      })
    }
    if (name === 'reveal_address') return text(await revealCached(String(args.address ?? '')))
    if (name === 'token_holders') return text(await holdersCached(String(args.token ?? ''), origin, Number(args.limit) || 25))
    if (name === 'batch_reveal') {
      const list = [...new Set(((args.addresses as unknown[]) ?? []).map(String))].slice(0, ACCESS.limits.public.batchReveal)
      const rows = await Promise.all(list.map(async (a) => {
        try {
          const r = await revealCached(a, true)
          return { address: r.address, tokens: r.holdings.length, stockValueUsd: r.stockValueUsd, score: r.score.value }
        } catch {
          return { address: a, error: 'Not a valid address or unreadable' }
        }
      }))
      return text({ rows })
    }
    if (name === 'compare_addresses') return text(compare(await revealCached(String(args.a ?? '')), await revealCached(String(args.b ?? ''))))
    if (name === 'exposure_fixes') return text({ fixes: fixesFor((await revealCached(String(args.address ?? ''))).score.factors) })
    if (name === 'token_concentration') {
      const h = await holdersCached(String(args.token ?? ''), origin, 100)
      return text({ token: h.token.symbol, holderCount: h.holderCount, asOfSnapshotBlock: h.asOfSnapshotBlock, concentration: concentration(h.top), note: 'Shares are of total supply from the listed holders. The index is a lower bound.' })
    }
    if (name === 'wallet_assets') {
      const r = await revealCached(String(args.address ?? ''), true)
      return text({ address: r.address, type: r.type, eth: r.eth, usdg: r.usdg, weth: r.weth, stockValueUsd: r.stockValueUsd, stockTokens: r.holdings, otherTokens: r.otherTokens, coverage: r.coverage })
    }
    if (name === 'approvals') return text(await approvalsFor(String(args.address ?? ''), ((args.spenders as unknown[]) ?? []).map(String)))
    if (name === 'resolve_handle') {
      const rec = await resolveHandle(kv, String(args.handle ?? ''))
      return rec ? text({ ...publicView(rec), payUrl: `${origin}/@${rec.handle}` }) : text({ error: 'No such handle' }, true)
    }
    if (name === 'list_tokens') return text({ tokens: await stockTokens() })
    return text({ error: 'unknown tool' }, true)
  } catch (e) {
    if (e instanceof BadInput || e instanceof NoSnapshot) return text({ error: e.message }, true)
    return text({ error: 'Chain data source failed. Try again shortly.' }, true)
  }
}

/** Stateless MCP over HTTP (JSON-RPC 2.0). */
export async function handleMcp(req: Request, origin: string, rl: Record<string, string>, kv: KV): Promise<Response> {
  if (req.method === 'GET') return json({ name: 'veilmere', transport: 'http', message: 'POST JSON-RPC here. See /docs.' }, 405, { ...rl, allow: 'POST' })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, rl)
  let msg: RpcMsg
  try {
    const v = await readJson(req)
    if (!isObject(v) || typeof v.method !== 'string') return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }, 400, rl)
    msg = v as unknown as RpcMsg
  } catch (e) {
    if (e instanceof BodyError && e.status === 413) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large' } }, 413, rl)
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, rl)
  }
  const reply = (result: unknown) => json({ jsonrpc: '2.0', id: msg.id ?? null, result }, 200, rl)
  switch (msg.method) {
    case 'initialize':
      return reply({
        protocolVersion: '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: 'veilmere', version: '0.1.0' },
      })
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS })
    case 'tools/call':
      return reply(await runTool(typeof msg.params?.name === 'string' ? msg.params.name : '', isObject(msg.params?.arguments) ? msg.params.arguments : {}, origin, kv))
    default:
      if (msg.method.startsWith('notifications/')) return new Response(null, { status: 202, headers: rl })
      return json({ jsonrpc: '2.0', id: msg.id ?? null, error: { code: -32601, message: 'Method not found' } }, 200, rl)
  }
}
