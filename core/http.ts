// Small request helpers shared by the API handler and the MCP endpoint.
export class BodyError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Reads a JSON body with a hard size cap. The cap applies to the bytes actually received, not to the Content-Length header. */
export async function readJson(req: Request, max = 16_384): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > max) throw new BodyError(413, 'The request body is too large.')
  const reader = req.body?.getReader()
  if (!reader) throw new BodyError(400, 'The request body is empty.')
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel().catch(() => {})
      throw new BodyError(413, 'The request body is too large.')
    }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    all.set(c, at)
    at += c.byteLength
  }
  try {
    return JSON.parse(new TextDecoder().decode(all))
  } catch {
    throw new BodyError(400, 'The request body is not valid JSON.')
  }
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const str = (v: unknown, max = 512) => (typeof v === 'string' ? v.slice(0, max) : '')
