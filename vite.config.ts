import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { handleApi } from './core/handler.ts'
import { INDEXED_PATHS, SITE_ORIGIN } from './src/routes.ts'
import type { Env } from './core/config.ts'

function readEnv(): Env {
  const env: Env = {}
  try {
    for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^(BSC_RPC_URL|BSC_LOGS_RPC_URL|SITE_URL|VME_CA|SERVER_SECRET|BLOCKSCOUT_API_KEY|ALCHEMY_KEY)=(.*)$/)
      if (m && m[2].trim()) env[m[1] as Exclude<keyof Env, 'HANDLES'>] = m[2].trim()
    }
  } catch {
    /* no .env */
  }
  return env
}

// Dev storage for handles: one JSON file, ignored by git. Production binds Cloudflare KV as HANDLES instead.
const devKv = {
  file: 'data/handles.json',
  read(): Record<string, string> {
    try { return JSON.parse(readFileSync(this.file, 'utf8')) } catch { return {} }
  },
  async get(k: string) { return this.read()[k] ?? null },
  async put(k: string, val: string) {
    const d = this.read()
    d[k] = val
    mkdirSync('data', { recursive: true })
    writeFileSync(this.file, JSON.stringify(d))
  },
}

// Serves the same handler used in production while developing.
const api = (): Plugin => ({
  name: 'veilmere-api',
  configureServer(server) {
    server.middlewares.use(async (nreq, nres, next) => {
      const host = nreq.headers.host ?? 'localhost:5173'
      const body = nreq.method === 'POST' ? await new Promise<string>((ok) => { let s = ''; nreq.on('data', (c) => (s += c)); nreq.on('end', () => ok(s)) }) : undefined
      const req = new Request(`http://${host}${nreq.url}`, { method: nreq.method, headers: nreq.headers as Record<string, string>, body })
      const res = await handleApi(req, { ...readEnv(), HANDLES: devKv })
      if (!res) return next()
      nres.statusCode = res.status
      res.headers.forEach((v, k) => nres.setHeader(k, v))
      nres.end(Buffer.from(await res.arrayBuffer()))
    })
  },
})

// The sitemap is written from the route table, so a new page cannot be left out of it.
const sitemap = (): Plugin => ({
  name: 'veilmere-sitemap',
  generateBundle() {
    const urls = INDEXED_PATHS.map((p) => `  <url><loc>${SITE_ORIGIN}${p}</loc></url>`).join('\n')
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
  },
})

export default defineConfig({ plugins: [react(), api(), sitemap()], build: { assetsInlineLimit: 0, // inlined fonts are data: URIs, which the CSP (font-src 'self') blocks
    target: 'es2022', rollupOptions: { output: { entryFileNames: 'assets/[name]-[hash]-b.js', chunkFileNames: 'assets/[name]-[hash]-b.js', assetFileNames: 'assets/[name]-[hash]-b[extname]' } } } })
