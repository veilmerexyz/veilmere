import { useEffect, useRef } from 'react'
import { Link, Page, Win } from '../ui.tsx'

/** Marks the section being read in the side list. */
function useSpy() {
  const toc = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = toc.current
    if (!nav || !('IntersectionObserver' in window)) return
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
    const heads = links.map((a) => document.getElementById(a.hash.slice(1))).filter((h): h is HTMLElement => !!h)
    const set = (id: string) => links.forEach((a) => a.toggleAttribute('aria-current', a.hash === '#' + id))
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (vis[0]) set(vis[0].target.id)
    }, { rootMargin: '-80px 0px -65% 0px' })
    heads.forEach((h) => io.observe(h))
    return () => io.disconnect()
  }, [])
  return toc
}

export function Docs() {
  const toc = useSpy()
  return (
    <Page title="Docs" status="Live" lede="Privacy control for BNB Chain: how Veilmere reads a wallet, scores its exposure, revokes approvals and receives at one-time addresses, with the limits of each.">
      <div className="doc-start">
        <Link to="/reveal"><b>Check a wallet</b><span>What the public can learn about an address, and how the score is built.</span></Link>
        <Link to="/receive"><b>Get paid privately</b><span>Keys, one link, one-time addresses, and what stays public.</span></Link>
        <Link to="/api"><b>Build with the API</b><span>Read-only endpoints and MCP tools. No key needed.</span></Link>
      </div>
      <div className="doc-g">
        <nav className="doc-nav doc-toc" aria-label="On this page" ref={toc}>
        <a href="#what-reveal-reads">What Reveal reads</a>
        <a href="#exposure-score">Exposure score</a>
        <a href="#limits">Limits</a>
        <a href="#track">Track</a>
        <a href="#approvals">Approvals</a>
        <a href="#other-erc-20-tokens">Other ERC-20 tokens</a>
        <a href="#receive-account-and-send">Receive, Account and Send</a>
        <a href="#contracts">Contracts</a>
        <a href="#api-limits">API limits</a>
        <a href="#mcp">MCP</a>
        <a href="#privacy-of-this-site">Privacy of this site</a>
      </nav>
        <div className="doc-main">
      <h2 id="what-reveal-reads">What Reveal reads</h2>
      <p>Everything comes from BNB Chain (chain id 56) over public RPC, plus DexScreener for token prices. Log history (payments, approvals) is fetched through this site, because free BNB Chain RPCs do not keep it, so the server sees which address a log query is about. Reveal states only what the chain proves.</p>
      <Win title="Fields" right="GET /reveal/{address}">
        <div className="tw">
          <table>
            <thead><tr><th>Field</th><th>Source</th><th>Method</th></tr></thead>
            <tbody>
              <tr><td>Holdings</td><td className="dim">balanceOf on every listed token</td><td className="dim">One Multicall3 read at the latest block</td></tr>
              <tr><td>Value</td><td className="dim">DEX prices from DexScreener</td><td className="dim">Deepest BNB Chain pool for the token</td></tr>
              <tr><td>First source</td><td className="dim">Transfer logs of held tokens, USDC and WBNB</td><td className="dim">Earliest inbound transfer to the address</td></tr>
              <tr><td>Links</td><td className="dim">Senders of those first transfers</td><td className="dim">Matched against the free label list</td></tr>
              <tr><td>Type</td><td className="dim">eth_getCode</td><td className="dim">Wallet or contract</td></tr>
            </tbody>
          </table>
        </div>
      </Win>

      <h2 id="exposure-score">Exposure score</h2>
      <p>A number from 0 to 100 counting what is readable from public data. Each point is tied to a stated observation, shown next to the score. It is not a risk rating and not a judgment of the owner.</p>
      <Win title="Factors" right="points, capped at 100">
        <div className="tw">
          <table>
            <tbody>
              <tr><td>Token holdings readable</td><td className="r">20</td></tr>
              <tr><td>Three or more different tokens</td><td className="r">10</td></tr>
              <tr><td>Token value above $500 / above $10,000</td><td className="r">8 / 15</td></tr>
              <tr><td>First source is a wallet (one hop)</td><td className="r">25</td></tr>
              <tr><td>First source is a known entity / contract / mint</td><td className="r">15 / 10 / 5</td></tr>
              <tr><td>Linked to a labeled address</td><td className="r">15</td></tr>
              <tr><td>Transactions sent: 5 or more / 20 or more</td><td className="r">5 / 10</td></tr>
            </tbody>
          </table>
        </div>
      </Win>

      <h2 id="limits">Limits</h2>
      <ul className="plain">
        <li>First source covers inbound transfers of tokens held now, USDC and WBNB. Native BNB funding is not traced.</li>
        <li>First source is checked for the three largest holdings, plus USDC when held (WBNB only when nothing else is held).</li>
        <li>Links come only from a small free label list: BNB Chain system contracts and the token list. Most addresses will show as unlabeled. That means unknown, not safe.</li>
        <li>Tokens that left the address are not listed. Reveal shows the current state.</li>
        <li>Holder lists use a snapshot plus recent transfers, and balances are re-read on chain. Holder count is as of the snapshot block. Share is relative to the top 300 balances.</li>
        <li>The public RPC is rate limited. Some history lookups can be skipped under load. The response says so in coverage.</li>
        <li>Prices are indicative. Veilmere is independent and not affiliated with BNB Chain or Binance.</li>
      </ul>

      <h2 id="track">Track</h2>
      <p>A list of wallets kept in this browser (localStorage). While the Track page is open, each wallet is read again every two minutes and balance changes of tokens are shown and, if you allow it, sent as browser notifications. You can export and import the list. Limits: nothing runs when the tab is closed, a transfer that nets to zero between two reads is not seen, and no server or account is involved.</p>

      <h2 id="approvals">Approvals</h2>
      <p>The approvals page lists active allowances of an address on the tokens, USDC and WBNB, checked with allowance(owner, spender) against Permit2, the PancakeSwap routers and any spender you add. Revoke asks your wallet to sign approve(spender, 0). Limit: approvals to other spenders are not found without the full Approval event history, which the public RPC cannot return. Add the spender address to check it.</p>

      <h2 id="other-erc-20-tokens">Other ERC-20 tokens</h2>
      <p>Reveal reads BNB, USDC, WBNB and the token list from the RPC. Listing every other ERC-20 an address holds needs an indexer. If the server has a Blockscout PRO API key, those tokens are added to the result; without a key they are not listed and the coverage notes say so.</p>

      <h2 id="receive-account-and-send">Receive, Account and Send</h2>
      <p>One stealth identity, three steps. Receive makes the keys in your browser and an invoice link. Send pays a link or a meta-address. Account scans the announcer with your viewing key and shows every payment as one combined balance.</p>
      <ul className="plain">
        <li>Receive: the link is /pay# followed by your meta-address and optional label, asset, amount and note. The part after # is never sent to a server.</li>
        <li>Send: the payer signs two transactions, a transfer to a new one-time address and an announcement on the ERC-5564 announcer. BNB and ERC-20 tokens are supported.</li>
        <li>Account: scans announcements in your browser, reads what each one-time address holds, and sweeps one or all of them to a wallet you choose. Progress is saved in this browser and the scan resumes where it stopped.</li>
      </ul>
      <p>Limits:</p>
      <ul className="plain">
        <li>Unlinkable, not invisible. Transaction hashes, tokens and amounts stay public, and so does the payer.</li>
        <li>Unlinkable holds for the payment itself. A sweep is public: sweeping to a wallet already known as yours links the one-time address to it. Sweep to a fresh wallet, or spend from the one-time address directly.</li>
        <li>A sweep needs gas at the one-time address. Fund it from a source unrelated to your main wallet, or the link is back. Veilmere never funds gas.</li>
        <li>Anyone with the link can pay you. Nobody can spend what they send without your spending key. Lose the key and the funds are gone, so back it up first.</li>
        <li>A log query covers at most 10,000 blocks, so long scans take many requests and may be retried.</li>
        <li>No paymaster and no relayer.</li>
      </ul>

      <h2 id="contracts">Contracts</h2>
      <p>Veilmere deploys no contract. It uses the ERC-5564 announcer and the ERC-6538 registry that already exist on BNB Smart Chain mainnet (chain id 56). Both were read with eth_getCode from the public RPC.</p>
      <div className="tw">
      <table>
        <thead><tr><th>Contract</th><th>Address</th><th>Code hash (keccak256)</th></tr></thead>
        <tbody>
          <tr><td>Announcer, ERC-5564</td><td className="m">0x55649E01B5Df198D18D95b5cc5051630cfD45564</td><td className="m dim">0x80ed491c...b77c4</td></tr>
          <tr><td>Registry, ERC-6538</td><td className="m">0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538</td><td className="m dim">0x61b22464...72447</td></tr>
        </tbody>
      </table>
      </div>
      <p className="note">Full hashes are in the README. The hashes show what is deployed; they are not an audit. Tested on a local copy of the chain. Not yet tested on a testnet or with a live wallet.</p>

      <h2 id="api-limits">API limits</h2>
      <p>20 requests per minute and 500 per day per IP, no key. Responses are cached for about a minute. Errors use JSON with an error code: bad_request, not_ready, rate_limited, upstream.</p>

      <h2 id="mcp">MCP</h2>
      <p>Stateless MCP over HTTP at /mcp with read-only tools and one derivation tool: reveal_address, wallet_assets, approvals, batch_reveal, compare_addresses, exposure_fixes, token_holders, token_concentration, list_tokens, resolve_handle, and create_receive_address. No tool holds keys and none sends a transaction. It calls the same code as the API and shares the same rate limit. Listed as a <a href="https://glama.ai/mcp/connectors/io.github.veilmerexyz/veilmere" rel="noopener">Glama connector</a>.</p>

      <h2 id="privacy-of-this-site">Privacy of this site</h2>
      <p>Addresses you enter are sent to the API to read public data. They are not stored or tied to an account.</p>
        </div>
      </div>
    </Page>
  )
}
