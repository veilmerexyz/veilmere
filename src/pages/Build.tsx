import { SITE_URL } from '../site.ts'
import { Page, Win } from '../ui.tsx'
import { Playground } from './Playground.tsx'

const MCP_LINE = `claude mcp add --transport http veilmere ${SITE_URL}/mcp`

export function Build() {
  return (
    <Page title="API and MCP" status="Live" lede="Read-only API and MCP server. It runs the same code as the site. No key needed, requests are rate limited.">
      <h2>API</h2>
      <Win title="Endpoints" right="GET, JSON, CORS open">
        <div className="tw">
          <table>
            <thead><tr><th>Path</th><th>Returns</th></tr></thead>
            <tbody>
              <tr><td className="m">/reveal/{'{address}'}</td><td className="dim">Holdings with value, first source, labeled links, exposure score, coverage notes.</td></tr>
              <tr><td className="m">/holders/{'{token}'}</td><td className="dim">Top holders of one stock token. Optional ?limit up to 100.</td></tr>
              <tr><td className="m">/tokens</td><td className="dim">Stock tokens with symbol, name, contract address.</td></tr>
              <tr><td className="m">/batch-reveal?a=0x..,0x..</td><td className="dim">Quick Reveal for up to 20 addresses per request. Counts as one request.</td></tr>
              <tr><td className="m">/approvals/0x..?spender=0x..</td><td className="dim">Active allowances on stock tokens, USDG, WETH against known and extra spenders.</td></tr>
              <tr><td className="m">/stats</td><td className="dim">Block height, token count, 24h mint and burn volume.</td></tr>
            </tbody>
          </table>
        </div>
      </Win>
      <pre>{`curl ${SITE_URL}/reveal/0x8bF780a819C86F0162b842568b6Cb1C40f578146`}</pre>
      <p className="note">Limits: 20 requests per minute and 500 per day per IP. Over the limit returns 429 with Retry-After. Results are cached for about a minute.</p>

      <h2>MCP</h2>
      <p>One line to connect Claude Code. Any MCP client that supports HTTP transport works with the same URL.</p>
      <pre>{MCP_LINE}</pre>
      <Win title="Tools" right="stateless HTTP, JSON-RPC">
        <div className="tw">
          <table>
            <tbody>
              <tr><td className="m">reveal_address</td><td className="dim">Same payload as GET /reveal.</td></tr>
              <tr><td className="m">token_holders</td><td className="dim">Same payload as GET /holders.</td></tr>
              <tr><td className="m">batch_reveal</td><td className="dim">Quick holdings, value and score for up to 20 addresses. Same as GET /batch-reveal.</td></tr>
              <tr><td className="m">compare_addresses</td><td className="dim">Shared tokens, first source and counterparties of two addresses.</td></tr>
              <tr><td className="m">exposure_fixes</td><td className="dim">One step per score factor, with what it does not fix.</td></tr>
              <tr><td className="m">token_concentration</td><td className="dim">Top holder, top 10 and concentration index for one token.</td></tr>
              <tr><td className="m">wallet_assets</td><td className="dim">ETH, USDG, WETH, stock tokens, and other ERC-20 tokens when the server has a Blockscout key.</td></tr>
              <tr><td className="m">approvals</td><td className="dim">Active allowances against known spenders. Read only.</td></tr>
              <tr><td className="m">create_receive_address</td><td className="dim">One-time address and announcement for a public meta-address, so an agent wallet can pay privately. Sends nothing and holds no keys. See Agents.</td></tr>
              <tr><td className="m">list_tokens</td><td className="dim">Same payload as GET /tokens.</td></tr>
            </tbody>
          </table>
        </div>
      </Win>
      <p className="note">Each tool returns the same payload as the matching API endpoint. Invalid input comes back as an error result with isError set.</p>
      <p className="note">The MCP layer calls the same functions as the API and shares its rate limit. Details and limits are in Docs.</p>
      <Playground />
    </Page>
  )
}
