import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { handleApi } from './core/handler.ts'
import type { Env } from './core/config.ts'

function readEnv(): Env {
  const env: Env = {}
  try {
    for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^(RPC_URL|LOGS_RPC_URL|SITE_URL|MERE_CA|SERVER_SECRET|BLOCKSCOUT_API_KEY)=(.*)$/)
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

export default defineConfig({ plugins: [react(), api()], build: { target: 'es2022' } })
