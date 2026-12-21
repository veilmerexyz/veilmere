<p align="center">
  <img src="public/og.png" alt="Veilmere: privacy control for Robinhood Chain" width="100%">
</p>

<p align="center">
  <a href="https://veilmere.xyz">Website</a> &nbsp;&nbsp;
  <a href="https://veilmere.xyz/reveal">Check a wallet</a> &nbsp;&nbsp;
  <a href="https://veilmere.xyz/docs">Docs</a> &nbsp;&nbsp;
  <a href="https://veilmere.xyz/roadmap">Roadmap</a> &nbsp;&nbsp;
  <a href="https://veilmere.xyz/api">API and MCP</a>
</p>

# Veilmere

Wallet privacy tools for Robinhood Chain (chain id 4663).

Anyone who learns one of your addresses can read its balance, where its first funds came from, who pays it and who it pays. Veilmere shows you that exposure and gives you tools to limit what the next payment reveals. Keys stay in your browser, and no account is needed.

## What it does

| Part | Question it answers | Tools |
| --- | --- | --- |
| Exposure | What can a stranger learn from my wallet? | Reveal, Compare, Batch Reveal, Exposure fixes, Share card, Track |
| Receiving | How do I get paid without listing it under my wallet? | Receive, Pay pages, Account, View key, Send, Payroll, Contacts, Portfolio, Key Vault |
| Permissions | Who can move my tokens? | Approvals |
| Leaks | What gives me away by accident? | Pre-send check |

### In more detail

**Exposure.** See what a stranger can read about any address.
- Reveal: holdings, where the first funds came from and an exposure score, with one concrete step for each reason the score is high.
- Compare, Batch Reveal, Share card and Track build on the same data.

**Receiving.** Get paid without listing every payment under your main wallet.
- Receive: create stealth keys and a pay link. Each payer pays a new one-time address (ERC-5564).
- Pay pages: anyone can pay a wallet that published its meta-address in the ERC-6538 registry, at `/pay/0x…`.
- Account: find your payments with your viewing key and sweep them to a wallet you choose.
- View key: read-only access for an accountant or a team, with a CSV export. It cannot move funds.
- Send, Payroll, Contacts, Portfolio and Key Vault work with the same keys.

**Permissions.** See which contracts can move your tokens, and revoke them from your own wallet.

**Leaks.** Before Send and Payroll, a check for lookalike addresses and for links Reveal can already see.

The full list, with what is live, in build, planned and in research, is on the [roadmap](https://veilmere.xyz/roadmap).

## What it does not do

- It does not hide transactions. Hashes, amounts and the payer stay public. A payment to a one-time address is unlinkable to your main wallet; nothing more.
- Sweeping to a wallet already known as yours links the two in public. So does paying the sweep's gas from your main wallet.
- It cannot change past history.
- The code is not audited. Start with small amounts.

## How private receiving works

1. You publish a meta-address: two public keys, one for spending and one for viewing.
2. A payer derives a fresh one-time address from it and pays there. The payment is announced through the ERC-5564 announcer.
3. Your viewing key scans the announcements and finds the payments that are yours.
4. Your spending key moves the funds when you choose.

Keys are made and kept in your browser. Veilmere never receives them and deploys no contracts of its own.

| Contract | Address | Runtime code keccak256 |
| --- | --- | --- |
| ERC-5564 announcer | `0x55649E01B5Df198D18D95b5cc5051630cfD45564` | `0x80ed491c57edc6d92b5a85cc7db2dfeb40bbab52476b5b09b9b21c5c907b77c4` |
| ERC-6538 registry | `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538` | `0x61b22464541951acbbdfade04109c34b08f91967ddb1ee92fcaffe4ab9172447` |

Check them yourself with `npm run verify:contracts`. A matching hash shows which code is deployed; it is not an audit.

## API and MCP

A read-only API and an MCP server run the same code as the site. No key is needed. See [veilmere.xyz/api](https://veilmere.xyz/api).

## Run it locally

Node 22 or later (`--experimental-strip-types` runs the TypeScript scripts).

```sh
npm install
cp .env.example .env    # optional, see below
npm run dev             # site and API on http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests, and Send, scan and Sweep on an in-process EVM with the real announcer and registry bytecode |
| `npm run snapshot` | Rebuild holder lists in `public/data/holders/` (about 20 minutes on the public RPC, resumable) |
| `npm run test:api [address]` | Call the API handler directly |

Testing status: the receiving flow is tested in-process and on a local fork of mainnet (`scripts/fork-check.ts`). It has not been run on a testnet or with a live wallet.

## Layout

- `core/` chain logic and the API handler. Plain `fetch`, runs on Workers or Node.
- `functions/_middleware.ts` Cloudflare Pages entry. Answers API paths and link previews; everything else is the static site.
- `src/` the React site.
- `tests/` node test runner suites.

## Configuration

Values go in `.env` locally or in encrypted variables on the host. Never commit them.

| Variable | Used for | Needed |
| --- | --- | --- |
| `RPC_URL` | Balances, blocks and calls. A keyed endpoint avoids public rate limits. | Recommended |
| `LOGS_RPC_URL` | `eth_getLogs` only. Free keyed tiers cap log ranges, so the public RPC is used when unset. | Optional |
| `SERVER_SECRET` | Signs holder-access sessions. Any long random string. | For sign-in |
| `MERE_CA` | MERE token contract. Holder access stays off while empty. | When MERE is live |
| `BLOCKSCOUT_API_KEY` | Adds other ERC-20 tokens and the earliest inbound transfer to Reveal. Used from the server only. | Optional |
| `SITE_URL` | Links, share images and the MCP command. | Before deploy |

## Deploy

Cloudflare Pages. Build command `npm run build`, output `dist`. Bind one KV namespace as `HANDLES`, set the variables above as encrypted variables, and add a rate limiting rule on the API paths; the limiter in code is per instance only.

## Security

Not audited. If you find a problem that could put funds or keys at risk, open a private security advisory on this repository instead of a public issue.

## License

MIT. See [LICENSE](LICENSE).
