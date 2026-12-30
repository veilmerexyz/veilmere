// One table for every page: title, description, status. The router, the menus, the page footer blocks and the
// Cloudflare middleware (for link previews) all read it, so a page cannot be listed in one place and missing in another.
export type RouteStatus = 'Live' | 'Beta' | 'In build'

export interface RouteInfo {
  path: string
  name: string
  group: 'Exposure' | 'Receiving' | 'Permissions' | 'Build' | 'Data' | 'About'
  status: RouteStatus
  /** One sentence. Also the meta description. */
  line: string
  how: string[]
  limits: string[]
  related: string[] // paths
}

export const ROUTES: RouteInfo[] = [
  { path: '/reveal', name: 'Reveal', group: 'Exposure', status: 'Live', line: 'Paste a wallet and see what the public can learn about it: holdings, where its first funds came from, and an exposure score.',
    how: ['Balances are read from the chain in one request.', 'The earliest inbound transfers are traced to find the first source of funds.', 'A fixed formula turns what is readable into a score from 0 to 100.'],
    limits: ['Other ERC-20 tokens show the 50 with the largest value. Unpriced tokens may be impostors.', 'First source lookups can be partial when the RPC is slow. Each result lists its coverage.', 'The score measures public data. It is not a guarantee of anonymity.'],
    related: ['/compare', '/batch', '/fixes', '/share', '/track'] },
  { path: '/compare', name: 'Compare', group: 'Exposure', status: 'Live', line: 'Put two wallets side by side to see what they share: tokens, first funding source and known counterparties.',
    how: ['Both wallets are read with the Reveal engine.', 'Shared tokens, a shared first source and shared labeled counterparties are listed.', 'A direct transfer between the two is checked.'],
    limits: ['A full read of two wallets can take up to a minute.', 'No shared item found does not prove the wallets are unrelated.'],
    related: ['/reveal', '/batch', '/fixes'] },
  { path: '/batch', name: 'Batch Reveal', group: 'Exposure', status: 'Live', line: 'Score up to 20 wallets at once in one sorted table. Export it as CSV.',
    how: ['Paste addresses separated by spaces, commas or new lines.', 'Each address gets a quick read: holdings, token value and a score from holdings only.', 'Sort and export the table.'],
    limits: ['Quick mode has no first source or links, so scores are lower bounds.', 'Holder access raises the limit of 20.'],
    related: ['/reveal', '/compare', '/access'] },
  { path: '/fixes', name: 'Exposure fixes', group: 'Exposure', status: 'Live', line: 'For each reason a wallet scores high, one concrete step to reduce it, and what that step cannot change.',
    how: ['The wallet is read and scored.', 'Each factor that added points maps to one step.', 'Every step states what it leaves unchanged.'],
    limits: ['Funds that are already linked stay linked.', 'Steps reduce what future readers can see. They do not edit history.'],
    related: ['/reveal', '/approvals', '/receive'] },
  { path: '/share', name: 'Share card', group: 'Exposure', status: 'Live', line: 'Turn a score into a 1200 by 630 image. It shows the number only: no address, no holdings.',
    how: ['Paste a wallet. It is scored with the Reveal engine.', 'The card is drawn in your browser from the score and its factors.', 'Download the image or post it.'],
    limits: ['The card shows the score at the moment of the read.', 'It shares a number. It does not prove ownership of the wallet.'],
    related: ['/reveal', '/fixes'] },
  { path: '/tokens', name: 'Token pages', group: 'Data', status: 'Live', line: 'Price, holders and concentration for every listed BNB Chain token.',
    how: ['The registry lists each token with its latest price.', 'Holder counts and the ten largest balances come from public indexers.', 'Each token page shows those holders and a concentration index.'],
    limits: ['Only the ten largest holders are listed.', 'Concentration is a lower bound when holders are unlabeled.'],
    related: ['/whales', '/reveal', '/api'] },
  { path: '/whales', name: 'Whale feed', group: 'Data', status: 'Live', line: 'The latest large token transfers. Filter by token and size.',
    how: ['Recent transfer logs are read from the chain.', 'Each is priced and sorted by size.', 'Filter by token or by minimum value.'],
    limits: ['Only a recent window is read. The public RPC limits log queries, so the feed can fail and say so.', 'Public tier shows transfers above a minimum size. Holder access lowers it.'],
    related: ['/tokens', '/access', '/reveal'] },
  { path: '/track', name: 'Track', group: 'Exposure', status: 'Live', line: 'Keep a list of wallets in this browser and get a notice when a balance changes while the page is open.',
    how: ['Add addresses to a list stored only in your browser.', 'The page re-reads them every two minutes while it is open.', 'Changes are logged and can trigger a notification.'],
    limits: ['The tab must stay open. Nothing runs in the background or on a server.', 'The public tier tracks 5 wallets. Holder access raises that.'],
    related: ['/reveal', '/approvals', '/access'] },
  { path: '/approvals', name: 'Approvals', group: 'Permissions', status: 'Beta', line: 'See which contracts can move your tokens, and revoke any of them from your own wallet.',
    how: ['Connect your wallet. Approvals scans its Approval events, in steps that retry when the RPC is slow.', 'Each allowance is read again on chain. Unlimited ones and unknown spenders are flagged.', 'Revoke one row, or all risky rows. Each is an approve(spender, 0) you sign in your wallet.'],
    limits: ['Approvals outside the blocks scanned are not listed. Scan further back to look deeper.', 'An RPC that refuses a query without a token address cannot be scanned.', 'Revoking costs gas and does not undo a past transfer. Tested on a local EVM. Not yet tested with a live wallet.'],
    related: ['/reveal', '/fixes', '/track'] },
  { path: '/receive', name: 'Receive', group: 'Receiving', status: 'Beta', line: 'Create your keys and an invoice link. Each payment lands on its own one-time address, so your payments are not listed under your main wallet until you sweep them to it.',
    how: ['Your browser makes the keys. The public half goes in the link after the #.', 'Add a label, asset, amount and note to make an invoice.', 'Each payer derives a new one-time address and announces it.'],
    limits: ['Transaction hashes, amounts and the payer stay public. Unlinkable, not invisible.', 'Lose the spending key and the funds are gone. Back it up first.', 'Not yet tested with a live wallet in a browser.'],
    related: ['/account', '/send', '/reveal'] },
  { path: '/account', name: 'Account', group: 'Receiving', status: 'Beta', line: 'See everything you received in one place. Account finds your one-time addresses with your viewing key, shows one balance, and moves funds to a wallet you choose.',
    how: ['Your viewing key stays in this tab. Announcements are fetched through this site and matched in the tab.', 'Progress is saved in your browser and resumes where it stopped.', 'Sweep one address or all of them to a wallet you choose.'],
    limits: ['A sweep is public. Sweeping to a wallet already known as yours links it to the one-time address, so use a fresh wallet.', 'A token sweep needs BNB at the one-time address. Fund it from a source that is not your main wallet.', 'The public RPC limits log ranges, so long scans take several requests.', 'Not yet tested with a live wallet in a browser.'],
    related: ['/receive', '/send', '/approvals'] },
  { path: '/view', name: 'View key', group: 'Receiving', status: 'Beta', line: 'Read-only access to your account for an accountant or a team. They see payments and balances, and cannot move funds.',
    how: ['The owner copies a view key in Account: the viewing key and the public half of the spending key.', 'The holder pastes it here. Payments are found and balances read in their browser.', 'Export the payments as CSV. Nothing is saved after the tab closes.'],
    limits: ['A view key shows every past and future payment to those keys and cannot be revoked. To end access, create new keys and move funds.', 'It cannot sweep, sign or move anything. Tested with unit tests, not yet with a live account.'],
    related: ['/account', '/receive', '/portfolio'] },
  { path: '/send', name: 'Send', group: 'Receiving', status: 'Beta', line: 'Pay a Veilmere link or a meta-address. Your payment goes to a new one-time address made for it.',
    how: ['Paste a pay link, a meta-address or a registered address.', 'Your browser derives a one-time address for this payment.', 'Your wallet signs the transfer, then the announcement.'],
    limits: ['Your address, the amount and the hashes stay public.', 'BNB and ERC-20 tokens only. Use a small amount first.'],
    related: ['/receive', '/account', '/reveal'] },
  { path: '/payroll', name: 'Payroll', group: 'Receiving', status: 'Beta', line: 'Pay many people from one CSV. Each recipient gets a new one-time address, and you sign each payment in your wallet.',
    how: ['Paste or upload a CSV: recipient, asset, amount, note.', 'Check the preview: valid rows, totals per asset, and any row to fix.', 'Send one recipient at a time and download a summary of the run.'],
    limits: ['The payer, amounts and hashes stay public. Each payment is two transactions, so a run of 20 asks your wallet 40 times.', 'A rejection in your wallet skips the rows after it. BNB and ERC-20 tokens only.', 'Tested on a local EVM with several recipients. Not yet tested with a live wallet.'],
    related: ['/send', '/contacts', '/receive'] },
  { path: '/contacts', name: 'Contacts', group: 'Receiving', status: 'Beta', line: 'Save the people you pay. Labels and notes are encrypted in this browser and never sent to a server.',
    how: ['Create an address book with a password.', 'Add a meta-address or pay link with a label and note.', 'Pick a contact in Send or Payroll.'],
    limits: ['A lost password cannot be recovered. Export the encrypted file as a backup.', 'Clearing browser data removes the book unless you exported it.'],
    related: ['/send', '/payroll'] },
  { path: '/portfolio', name: 'Portfolio', group: 'Receiving', status: 'Beta', line: 'Every one-time address you own, added up with values from DEX prices. Calculated in your browser.',
    how: ['Account finds your one-time addresses with your viewing key.','Portfolio reads their balances and adds them up by asset and by address.','A value shows only when a price exists.'],
    limits: ['BNB and USDC have no price source here, so they show a balance and no value.','Prices are indicative. Tested on arithmetic only, not yet checked against a live wallet.'],
    related: ['/account','/receive','/reveal'] },
  { path: '/vault', name: 'Key Vault', group: 'Receiving', status: 'Beta', line: 'Split your stealth keys into shares. Any few restore the keys, and fewer reveal nothing.',
    how: ['Pick how many shares to make and how many restore the keys.','Store each share in a different place, as text or a QR code.','Paste enough shares to restore the keys in this tab.'],
    limits: ['Anyone with enough shares holds your spending key. Shares are not encrypted.','Lose too many shares and the keys cannot be restored from them.'],
    related: ['/receive','/account'] },
  { path: '/agents', name: 'Agents', group: 'Build', status: 'Beta', line: 'Let an AI agent pay you privately through an MCP tool that makes one-time addresses from your public link.',
    how: ['The agent calls create_receive_address with your link and an amount.','It pays the returned address and announces the payment.','You find it in Account, marked as an agent payment.'],
    limits: ['The tool holds no key and sends nothing. The payer, amount and hashes stay public.','Tested on a local EVM. Not yet tested with a real MCP client against the hosted server.'],
    related: ['/api','/account','/receive'] },
  { path: '/dossier', name: 'Dossier', group: 'Exposure', status: 'In build', line: 'What an investigator could infer about a wallet from its history, with evidence and confidence.',
    how: ['Planned: an activity-hour histogram, size class, funding origin, habits and related wallets.', 'Every point is computed from transactions and labeled as inferred.'],
    limits: ['Not built yet. It needs full transaction history from the Blockscout API.'],
    related: ['/reveal', '/link', '/fixes'] },
  { path: '/link', name: 'Link test', group: 'Exposure', status: 'In build', line: 'Test whether two or more of your wallets can be linked, with the evidence.',
    how: ['Planned: shared first funding, shared counterparties, direct transfers and similar activity hours.', 'The verdict is Linked, Possibly linked or No link found, with an open formula.'],
    limits: ['Not built yet. "No link found" will never be a guarantee.'],
    related: ['/compare', '/reveal', '/dossier'] },
  { path: '/close', name: 'Close it', group: 'Exposure', status: 'In build', line: 'A step by step plan that closes the gaps Reveal finds, with the score before and after.',
    how: ['Planned: steps ordered by score factor, each with an action you can run here.', 'After each on-chain step the wallet is read again and the real new score is shown.'],
    limits: ['Not built yet. Some gaps cannot be closed because history is permanent.'],
    related: ['/fixes', '/approvals', '/receive'] },
  { path: '/handle', name: 'Handles', group: 'Receiving', status: 'In build', line: 'A short name for your pay link, such as veilmere.xyz/@name.',
    how: ['Planned: claim a name by signing a message. No gas, no funds held, no keys stored.', 'The name points to your public meta-address only.'],
    limits: ['Built and tested, not open yet. The server would store the name, the public meta-address and the signing wallet.'],
    related: ['/receive', '/account'] },
  { path: '/api', name: 'API and MCP', group: 'Build', status: 'Live', line: 'Read-only API and MCP server. It runs the same code as the site. No key needed.',
    how: ['Call the endpoints over HTTP, no key needed.', 'Or add the MCP server to Claude Code with one command.', 'Both share one rate limit.'],
    limits: ['Rate limited per IP and per tier.', 'Nothing here holds keys or writes to the chain.'],
    related: ['/docs', '/access', '/changelog'] },
  { path: '/access', name: 'Holder access', group: 'Build', status: 'In build', line: 'Higher limits for VME holders. Nothing is held, locked or staked.',
    how: ['Sign a message with your wallet.', 'The server reads your VME balance and sets a tier.', 'Tiers raise rate limits, batch size and watchlist size.'],
    limits: ['Opens when the VME contract address is set.'],
    related: ['/api', '/batch', '/track'] },
  { path: '/docs', name: 'Docs', group: 'Build', status: 'Live', line: 'How Veilmere works: data sources, the score, private receiving and its limits.', how: [], limits: [], related: ['/api', '/reveal', '/receive'] },
  { path: '/roadmap', name: 'Roadmap', group: 'About', status: 'Live', line: 'What is live, in development and in research. No dates.', how: [], limits: [], related: ['/changelog', '/docs'] },
  { path: '/changelog', name: 'Changelog', group: 'About', status: 'Live', line: 'What changed in each module, and what is still limited.', how: [], limits: [], related: ['/roadmap', '/docs'] },
  { path: '/tools', name: 'Tools', group: 'About', status: 'Live', line: 'Every tool and its status. Each reads public chain data, and keys stay in your browser.', how: [], limits: [], related: [] },
]

/** Old addresses keep working. They are replaced in the address bar, not duplicated. */
export const REDIRECTS: Record<string, string> = { '/shield': '/receive', '/read': '/whales', '/build': '/api', '/token-access': '/access' }

export const routeFor = (path: string) => ROUTES.find((r) => r.path === path)

export const SITE_ORIGIN = 'https://veilmere.xyz'

/** Pages offered to search engines: the home page and every page that works today. */
export const INDEXED_PATHS = ['/', ...ROUTES.filter((r) => r.status !== 'In build').map((r) => r.path)]

/** Whether the app has a page at this path. Anything else is answered with a 404. */
export const isPage = (path: string) =>
  path === '/' || path === '/pay' || path === '/motion' || !!routeFor(path) || path in REDIRECTS ||
  /^\/(pay|token)\/[^/]+$/.test(path) || /^\/@[^/]+$/.test(path) || /^\/google[0-9a-f]+(\.html)?$/.test(path)
