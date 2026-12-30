<p align="center">
  <a href="https://veilmere.xyz"><img src="public/og.png" alt="Veilmere: privacy control for BNB Chain" width="100%"></a>
</p>

<p align="center">
  <a href="https://veilmere.xyz"><img src="https://img.shields.io/badge/veilmere.xyz-open_the_app-0b0f14?style=for-the-badge" alt="Open veilmere.xyz"></a>
  <a href="https://x.com/veilmere"><img src="https://img.shields.io/badge/@veilmere-follow_on_X-0b0f14?style=for-the-badge&logo=x" alt="Follow @veilmere on X"></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/veilmere"><img src="https://img.shields.io/npm/v/veilmere?label=npm&color=0b0f14" alt="npm"></a>
  <a href="https://registry.modelcontextprotocol.io/?q=Veilmere"><img src="https://img.shields.io/badge/MCP_Registry-listed-0b0f14" alt="MCP Registry"></a>
  <a href="https://glama.ai/mcp/connectors/io.github.veilmerexyz/veilmere"><img src="https://glama.ai/mcp/connectors/io.github.veilmerexyz/veilmere/badges/score.svg" alt="Glama"></a>
  <a href="https://skills.sh/veilmerexyz/veilmere"><img src="https://skills.sh/b/veilmerexyz/veilmere" alt="skills.sh"></a>
  <a href="https://mcptry.com/servers/io.github.veilmerexyz/veilmere"><img src="https://mcptry.com/badge/io.github.veilmerexyz/veilmere" alt="mcptry"></a>
  <a href="https://lobehub.com/mcp/veilmere"><img src="https://lobehub.com/badge/mcp/veilmere" alt="LobeHub"></a>
</p>

# Veilmere

**Wallet privacy tools for BNB Chain.**

A public address exposes its balances, funding history and counterparties to anyone who holds it. Veilmere shows what an address reveals and lets you receive payments to one-time addresses that are not listed under your main wallet.

Built on BNB Chain (chain id 56). No account is required, and keys stay in your browser.

## VME

VME is on BNB Chain.

Contract: `0xcd6724133c747De70801240Ec4afbC51E7CB7777`

[Trade on Flap](https://flap.sh/bnb/0xcd6724133c747De70801240Ec4afbC51E7CB7777)

## Check a wallet

<a href="https://veilmere.xyz/reveal"><img src="docs/img/reveal.jpg" alt="Reveal" width="100%"></a>

**Reveal** reads public data for any address and reports:

- token holdings
- the source of its first funds
- an exposure score out of 100, with the factors behind it
- a recommended action for each factor

The score measures how much can be read from public data. It is not a risk rating. Wallets can also be compared, checked in batches, tracked over time and shared as an image.

## Receive payments

<a href="https://veilmere.xyz/receive"><img src="docs/img/receive.jpg" alt="Receive" width="100%"></a>

Share one payment link. Each payment goes to a new one-time address that only you can spend from.

```mermaid
flowchart LR
  A([You share a pay link]) --> B([A payer opens it])
  B --> C([A new address is made for this payment])
  C --> D([The payment is announced on chain])
  D --> E([Your viewing key finds it])
  E --> F([Your spending key moves it])
```

The link contains two public keys. The payer's browser derives a one-time address from them, sends the payment and announces it on chain through ERC-5564. Your viewing key identifies the payments that belong to you, and your spending key moves them.

A viewing key can be shared with an accountant or a team. It provides read access and export, and cannot move funds.

> **Back up your keys before sharing the link.** If the spending key is lost, funds sent to those addresses cannot be recovered by anyone, including Veilmere.

## Manage approvals

<a href="https://veilmere.xyz/approvals"><img src="docs/img/approvals.jpg" alt="Approvals" width="100%"></a>

Contracts you have interacted with may still be able to move your tokens. **Approvals** lists them and lets you revoke any of them from your own wallet. Reading requires only an address, and nothing is sent until you sign.

## Features

| Area | Tools |
| --- | --- |
| Exposure | Reveal, Compare, Batch Reveal, Exposure fixes, Share card, Track |
| Receiving | Receive, Pay pages, Account, View key, Send, Payroll, Contacts, Portfolio, Key Vault |
| Permissions | Approvals |
| Leak prevention | Pre-send check for lookalike addresses and already-visible links |

What is live, in build and planned is on the [roadmap](https://veilmere.xyz/roadmap).

## Limitations

- Transactions remain public, including amounts, hashes and the paying wallet.
- A one-time address keeps a payment separate from your main wallet until you link them, for example by sweeping into it or paying the sweep gas from it.
- Existing on-chain history cannot be changed.
- The code has not been audited. The receiving flow is tested in-process and on a local fork of mainnet, not yet with a live wallet.

## For developers and agents

A read-only API and an MCP server run the same code as the site. No key is needed. Details at [veilmere.xyz/api](https://veilmere.xyz/api).

```sh
npx veilmere@0.1.0 reveal 0xYourAddress   # one command
npx veilmere@0.1.0 mcp                    # MCP server for your agent
```

To run the whole site, with Node 22 or later:

```sh
npm install
npm run dev
```

`npm test` runs Send, scan and Sweep on an in-process EVM with the real announcer and registry bytecode. `npm run verify:contracts` checks the code at these two public contracts. Veilmere deploys none of its own.

| Contract | Address |
| --- | --- |
| ERC-5564 announcer | `0x55649E01B5Df198D18D95b5cc5051630cfD45564` |
| ERC-6538 registry | `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538` |

Settings are listed in [`.env.example`](.env.example), hosting in [`DEPLOY.md`](DEPLOY.md).

## Updates

Follow [@veilmere](https://x.com/veilmere) on X.

## Security

Found something that could put funds or keys at risk? Open a private security advisory, not a public issue.

MIT. See [LICENSE](LICENSE).
