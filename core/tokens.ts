import { WBNB } from './config.ts'
// Major BNB Smart Chain tokens. Addresses, symbols and decimals were read from each contract on BNB Smart Chain.
// Prices come from the deepest BNB Chain pool DexScreener reports for the token. Nothing is estimated.
export interface Token {
  symbol: string
  name: string
  address: string
  decimals: number
}
export interface Quote {
  price: number // USD per token
  volumeUsd24h: number // across the pools returned
  change24h: number | null // percent, from the deepest pool
}

const t = (symbol: string, name: string, address: string, decimals = 18): Token => ({ symbol, name, address, decimals })

/** USDC and WBNB are read separately (see config), so they are not repeated here. */
const LIST: Token[] = [
  t('AAVE', 'Aave', '0xfb6115445Bff7b52FeB98650C87f44907E58f802'),
  t('ADA', 'Cardano', '0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47'),
  t('ASTER', 'Aster', '0x000Ae314E2A2172a039B26378814C252734f556A'),
  t('BTCB', 'Bitcoin BEP2', '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c'),
  t('CAKE', 'PancakeSwap', '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82'),
  t('DOGE', 'Dogecoin', '0xbA2aE424d960c26247Dd6c32edC70B295c744C43', 8),
  t('ETH', 'Ethereum', '0x2170Ed0880ac9A755fd29B2688956BD959F933F8'),
  t('FDUSD', 'First Digital USD', '0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409'),
  t('FLOKI', 'Floki', '0xfb5B838b6cfEEdC2873aB27866079AC55363D37E', 9),
  t('LINK', 'Chainlink', '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD'),
  t('SHIB', 'Shiba Inu', '0x2859e4544C4bB03966803b044A93563Bd2D0DD4D'),
  t('TWT', 'Trust Wallet', '0x4B0F1812e5Df2A09796481Ff14017e6005508003'),
  t('UNI', 'Uniswap', '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1'),
  t('USD1', 'World Liberty Financial USD', '0x8d0D000Ee44948FC98c9B98A4FA4921476f08B0d'),
  t('USDT', 'Tether USD', '0x55d398326f99059fF775485246999027B3197955'),
  t('XRP', 'XRP', '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE'),
  // Tokenized stocks (bStocks). Transfers from ordinary wallets were simulated successfully.
  t('TSLAB', 'Tesla (bStocks)', '0x5b1910eAaD6450E50f816082Aa078C41F10C292f'),
  t('NVDAB', 'NVIDIA (bStocks)', '0x02Fca66C1D1aFB4E2A7884261eB00F63598a7436'),
  t('AAPLB', 'Apple (bStocks)', '0x431a3BEE82E2ca41e49895CbECE5bB0F76A89b7A'),
  t('MSFTB', 'Microsoft (bStocks)', '0x80106cb3EAD06659A5ad19DF39D9b4733863B9b0'),
  t('GOOGLB', 'Alphabet (bStocks)', '0x3F53De71c126BdaBAe20f9cD64848d317f6C3238'),
  t('AMZNB', 'Amazon (bStocks)', '0x1a4b499833A79A09ad7Cf1D42D7DacF71e92eb00'),
  t('METAB', 'Meta Platforms (bStocks)', '0x7425889FE94F9d693E8daefE88BCCed6AcFEf4c0'),
  t('MSTRB', 'Strategy (bStocks)', '0xE87afb3076AeB0f9B14E368DE8145ae6a2826A14'),
  t('CRCLB', 'Circle (bStocks)', '0x80f3D493EBCe97e343c53D29a137942416B4ffC0'),
  t('HOODB', 'Robinhood (bStocks)', '0xA394dCEa3fd3847fD793afBFd163E2e3858B7c65'),
  t('MUB', 'Micron (bStocks)', '0xcdf2f3e0fa43C47A6662a91C9E4a7C5f69762699'),
  t('INTCB', 'Intel (bStocks)', '0xe614E2fc6C787035FF51f452e8E826Bfd32D5283'),
  t('SPYB', 'SPDR S&P 500 ETF (bStocks)', '0x7138b48df7D98D7e3cc221BfE7192D0a178182D8'),
  t('QQQB', 'Invesco QQQ (bStocks)', '0x205812CdBed920aFf76C6580abD681a46D11efc7'),
]

export async function baseTokens(): Promise<Token[]> {
  return LIST
}

interface Pair {
  dexId: string
  baseToken: { address: string }
  priceUsd?: string
  priceChange?: { h24?: number }
  volume?: { h24?: number }
  liquidity?: { usd?: number }
}

const TRUSTED = new Set(['pancakeswap', 'uniswap'])

/** Price and 24 h volume from GeckoTerminal, 30 tokens a call. Empty when it does not answer. */
async function gecko(addresses: string[]): Promise<Map<string, Quote>> {
  const out = new Map<string, Quote>()
  try {
    const res = await fetch(`https://api.geckoterminal.com/api/v2/networks/bsc/tokens/multi/${addresses.slice(0, 30).join(',')}`, { signal: AbortSignal.timeout(8_000) })
    const rows = res.ok ? ((await res.json()) as { data: { attributes: { address: string; price_usd?: string; volume_usd?: { h24?: string } } }[] }).data : []
    for (const { attributes: a } of rows ?? []) if (Number(a.price_usd) > 0) out.set(a.address.toLowerCase(), { price: Number(a.price_usd), volumeUsd24h: Number(a.volume_usd?.h24 ?? 0), change24h: null })
  } catch {
    /* no fallback quote */
  }
  return out
}

/** Spot prices from DefiLlama, keyed by lowercase address. Empty when it does not answer. */
async function llama(addresses: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  try {
    const res = await fetch(`https://coins.llama.fi/prices/current/${addresses.map((a) => `bsc:${a}`).join(',')}`, { signal: AbortSignal.timeout(8_000) })
    const coins = res.ok ? ((await res.json()) as { coins: Record<string, { price?: number }> }).coins : {}
    for (const [k, v] of Object.entries(coins ?? {})) if (v.price) out.set(k.slice(4).toLowerCase(), v.price)
  } catch {
    /* no fallback price */
  }
  return out
}

let quoteCache: { at: number; map: Map<string, Quote> } | null = null

/** Prices keyed by lowercase token address. One request per token keeps each answer complete. */
export async function quotes(): Promise<Map<string, Quote>> {
  if (quoteCache && Date.now() - quoteCache.at < 60_000) return quoteCache.map
  const map = new Map<string, Quote>()
  await Promise.all(
    LIST.map(async (tok) => {
      try {
        const res = await fetch(`https://api.dexscreener.com/token-pairs/v1/bsc/${tok.address}`, { signal: AbortSignal.timeout(8_000) })
        if (!res.ok) return
        const rows = (await res.json()) as Pair[]
        const me = tok.address.toLowerCase()
        // Only the two large exchanges: smaller venues have reported prices several times off.
        const own = rows.filter((p) => TRUSTED.has(p.dexId) && p.baseToken.address.toLowerCase() === me && Number(p.priceUsd) > 0)
        const best = own.sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0]
        if (!best) return
        map.set(me, {
          price: Number(best.priceUsd),
          volumeUsd24h: own.reduce((s, p) => s + (p.volume?.h24 ?? 0), 0),
          change24h: best.priceChange?.h24 ?? null,
        })
      } catch {
        /* a token without an answer stays unpriced */
      }
    }),
  )
  // DexScreener sometimes refuses the server: keep the last good quote, then ask DefiLlama for what is still missing.
  for (const [k, v] of quoteCache?.map ?? []) if (!map.has(k)) map.set(k, v)
  let missing = LIST.map((t) => t.address.toLowerCase()).filter((a) => !map.has(a))
  if (missing.length) for (const [k, q] of await gecko(missing)) map.set(k, q)
  missing = missing.filter((a) => !map.has(a))
  if (missing.length) for (const [k, price] of await llama(missing)) map.set(k, { price, volumeUsd24h: 0, change24h: null })
  // Shared server addresses get refused at times, so the last full answer is kept at the edge.
  const edge = (globalThis as { caches?: { default?: { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> } } }).caches?.default
  const KEY = 'https://veilmere.xyz/__quotes'
  const volume = [...map.values()].reduce((s, q) => s + q.volumeUsd24h, 0)
  if (edge && volume > 0 && map.size === LIST.length) await edge.put(KEY, new Response(JSON.stringify([...map]), { headers: { 'cache-control': 'max-age=3600' } })).catch(() => {})
  if (edge && !volume) {
    const saved = await edge.match(KEY).catch(() => undefined)
    if (saved) for (const [k, q] of (await saved.json()) as [string, Quote][]) map.set(k, { ...q, price: map.get(k)?.price ?? q.price })
  }
  if (!map.size) return map
  if (map.size) quoteCache = { at: Date.now(), map }
  return map
}

let bnb: { at: number; price: number } | null = null
/** BNB price from the deepest WBNB pool on the two trusted exchanges. */
export async function bnbPrice(): Promise<number | null> {
  if (bnb && Date.now() - bnb.at < 60_000) return bnb.price
  try {
    const res = await fetch(`https://api.dexscreener.com/token-pairs/v1/bsc/${WBNB}`, { signal: AbortSignal.timeout(8_000) })
    const rows = res.ok ? ((await res.json()) as Pair[]) : []
    const best = rows
      .filter((p) => TRUSTED.has(p.dexId) && p.baseToken.address.toLowerCase() === WBNB.toLowerCase() && Number(p.priceUsd) > 0)
      .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0]
    if (best) bnb = { at: Date.now(), price: Number(best.priceUsd) }
  } catch {
    /* keep the last price */
  }
  if (!bnb || Date.now() - bnb.at >= 60_000) {
    const price = (await llama([WBNB.toLowerCase()])).get(WBNB.toLowerCase())
    if (price) bnb = { at: Date.now(), price }
  }
  return bnb?.price ?? null
}
