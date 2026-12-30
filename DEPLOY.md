# Deploying Veilmere

This is a checklist, not a record of a deploy. Nothing here has been run against production. Do not paste secret values into this file, a chat or a commit. Set them in the Cloudflare dashboard only.

## 1. Cloudflare Pages

1. Create a Pages project from the repository (or upload `dist` with Wrangler).
2. Build command: `npm run build`
3. Build output directory: `dist`
4. Node version: 22 or newer (the tests use `--experimental-strip-types`).
5. Functions: the folder `functions/` is picked up automatically. `functions/_middleware.ts` answers the API paths and sets page titles.
6. Holder lists: run `npm run snapshot` before building and keep `public/data/holders/*.json` in the build. Without them the holder and whale pages answer "not ready".
7. KV: create a KV namespace and bind it to the Pages project with the variable name `HANDLES`. Without it, handles are kept in memory and are lost on every restart.

## 2. Environment variables

Set these in Pages, Settings, Variables and Secrets. Production and Preview are separate, so set both if you test on previews.

| Name | Kind | Needed | Purpose |
| --- | --- | --- | --- |
| `SERVER_SECRET` | Secret | Yes, for sign-in and handles | Signs sessions and nonces. Use a long random value. Rotate it to log everyone out. |
| `SITE_URL` | Plain text | Yes | Public base URL, used in the docs and the MCP command. |
| `BSC_RPC_URL` | Secret | Recommended | A keyed BNB Chain RPC for balances and calls. The public one is rate limited. |
| `BSC_LOGS_RPC_URL` | Secret | Yes | A keyed endpoint that serves `eth_getLogs` history (10,000 blocks a call, for example NodeReal). Without it payment and approval scans fail. |
| `ALCHEMY_KEY` | Secret | Recommended | First funding source in Reveal. |
| `BLOCKSCOUT_API_KEY` | Secret | Optional | Adds first funding source and other ERC-20 tokens to Reveal. Sent from the server only. |
| `VME_CA` | Plain text | Optional | VME contract address. Holder access stays off until it is set. |
| `HANDLES` | KV binding | Recommended | Handle records. |

The browser never receives any of these. The bundle is built from `src/`, which reads none of them. After a build, check that `dist` contains none of the variable names: `rg -l "SERVER_SECRET|BLOCKSCOUT_API_KEY|BSC_RPC_URL" dist` should print nothing.

Deploys of contracts are out of scope: Veilmere deploys none and uses the existing ERC-5564 announcer and ERC-6538 registry.

## 3. Rate limits

The limiter in `core/ratelimit.ts` is per instance and in memory, so it is a courtesy limit. Add Cloudflare rules for hard limits. Suggested starting values, per IP, adjust after you see real traffic.

| Path | Method | Suggested limit | Action |
| --- | --- | --- | --- |
| `/reveal/*` | GET | 20 per minute | Block for 1 minute |
| `/batch-reveal` | GET | 6 per minute | Block for 1 minute |
| `/approvals/*` | GET | 20 per minute | Block for 1 minute |
| `/holders/*` | GET | 30 per minute | Block for 1 minute |
| `/mcp` | POST | 20 per minute | Block for 1 minute |
| `/handle/claim` | POST | 5 per hour | Block for 1 hour |
| `/handle/mine`, `/access/login` | POST | 10 per minute | Block for 10 minutes |
| `/access/nonce` | GET | 20 per minute | Block for 1 minute |
| `/market`, `/stats`, `/tokens`, `/transfers` | GET | 120 per minute | Challenge |

Also turn on Bot Fight Mode only if the API is not meant for scripts. The MCP and API are used by scripts, so do not put a challenge on `/mcp`, `/reveal/*` or `/batch-reveal`.

## 4. Check the Content Security Policy in production

Headers come from `public/_headers`. After the first deploy, open each page below with the browser console open and look for lines that start with "Refused to".

| Page | What to try | Should work |
| --- | --- | --- |
| `/` | Load, wait for the example card and the chart | Fonts load, the photo shows, numbers appear |
| `/reveal` | Reveal an address | Result and graph appear |
| `/receive` | Generate keys, create a link | Link and QR code appear (QR is a `data:` image) |
| `/account` | Load a backup file | Scan starts |
| `/send` | Paste a pay link, connect a wallet | Wallet popup opens, pre-send check loads |
| `/approvals` | Connect a wallet, scan | Allowances list loads (needs the RPC host in `connect-src`) |
| `/vault` | Create shares, press QR | QR code appears |
| `/agents` | Make an address | The call to `/mcp` returns a result |

Fixes if something is refused:

- Your own RPC host: add it to `connect-src` in `public/_headers`. The browser talks to `https://bsc-dataseed.bnbchain.org` directly for reads and for the wallet client.
- Blocked image or download: check `img-src` has `data:` and `blob:`.
- Do not add `'unsafe-eval'` or a wildcard for scripts. The app does not need them.

Then check the other headers with `curl -sI https://YOUR_DOMAIN/` and confirm `x-content-type-options`, `x-frame-options`, `referrer-policy` and `content-security-policy` are present.

## 5. Health checks after deploy

- `GET /health` returns `{"ok":true}`.
- `GET /ready` returns `ready: true` once the RPC answers. Its `checks` show whether Blockscout and the secret are set.
- `GET /reveal/0x000000000000000000000000000000000000dEaD` returns JSON.
- `POST /mcp` with `tools/list` lists `create_receive_address`.

## 6. Real wallet test checklist

Nothing below has been done yet. All tools were tested only on a local EVM, with unit tests and in the browser pane without a wallet. Use a wallet that holds a small amount on BNB Chain (chain id 56). Use amounts you can lose. Use a new wallet as the payer and another as the receiver where a step says so, so the test does not link your real wallets.

### Receive, pay, scan, sweep

1. Open `/receive`, press Generate keys. Expected: a meta-address and a pay link appear. Download the encrypted backup with a password you will remember.
2. Copy the pay link. In another browser profile with a different wallet, open the link and pay a small BNB amount. Expected: the wallet asks twice (transfer, announce) and the page shows the one-time address and two transaction links.
3. Open the explorer links. Expected: the transfer goes to a one-time address, not to your main wallet. The payer and amount are public.
4. Back in the first profile, open `/account`, load the backup. Press scan. Expected: the payment appears with status Unswept, and the balance equals what was sent.
5. Press Sweep on that row to a wallet you control. Expected: you need a little BNB at the one-time address for gas first (fund it from a source that is not your main wallet). After the sweep the row shows Empty and the destination balance rises.
6. Open `/portfolio`. Expected: the asset appears with a value only where a price exists, and BNB shows as "No price".

### Send and the pre-send check

7. In `/send`, paste the same pay link and connect the payer wallet. Expected: the "Before you send" panel shows a risk level with reasons, and the lookalike check runs (a note appears if the RPC refuses the log query).
8. Pay a second time to the same link. Expected: the panel now warns about a previous payment to this recipient.

### Approvals

9. With a test token, give an approval to any address (a swap site or a plain `approve` call). Open `/approvals`, connect that wallet, scan with depth "30M" first. Expected: the allowance appears, unlimited or unknown spenders are flagged.
10. Press Revoke on that row. Expected: the wallet asks to sign `approve(spender, 0)`, the row status changes to done and the allowance reads zero after a refresh.
11. If the scan fails with an RPC error, switch depth or press Resume. Expected: a short error line, no raw request text.

### Payroll

12. Open `/payroll`. Paste two lines with two different meta-addresses (two receivers you control), small BNB amounts. Expected: the preview shows two valid rows and totals.
13. Run it. Expected: the wallet asks four times (two per recipient). A summary CSV downloads. Each receiver finds its payment in `/account`.
14. Repeat with one invalid line. Expected: the row shows an error before sending and nothing is signed for it.

### Key Vault

15. In `/vault`, with keys loaded, create 3 shares with 2 needed. Save each share in a different place.
16. Reload the page (keys leave memory). Paste any two shares in "Restore from shares". Expected: "Keys restored in this tab", and `/account` can scan again. Paste one share only: expected an error that more shares are needed.

### Agents

17. In `/agents`, enter your pay link and an amount. Expected: a one-time address and announcement data. Pay it from a wallet and call the announcer with that data. Expected: `/account` shows the payment with an Agent badge.

### What a pass means

A pass means every expected result above was seen with a real wallet and the public RPC. Write down anything that differs. Until then the pages say "Not yet tested with a live wallet" and that line should stay.

## 7. Known gaps before launch

- Content Security Policy is untested on Cloudflare. Check section 4 first.
- The in-memory limiter does not share state between instances. Use the Cloudflare rules in section 3.
- Whether the public RPC accepts `eth_getLogs` without an address filter is unknown. Approvals, the lookalike address check and Account depend on it. If it refuses, set `BSC_LOGS_RPC_URL`.
- No external audit. Veilmere deploys no contracts, but the key handling and the stealth code have only been tested by the project's own tests.
