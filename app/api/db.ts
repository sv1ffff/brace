import { getRequestContext } from '@cloudflare/next-on-pages'

export const runtime = 'edge'

export type Env = { DB: D1Database }

export function db() {
  const env = getRequestContext().env as unknown as Env
  return env.DB
}

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

export function code(length = 8) {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length]
  return out
}

export async function ensureSchema(database: D1Database) {
  await database
    .prepare(
      `CREATE TABLE IF NOT EXISTS documents (
         id TEXT PRIMARY KEY,
         owner TEXT NOT NULL,
         share_code TEXT NOT NULL UNIQUE,
         title TEXT NOT NULL,
         json TEXT NOT NULL,
         bytes INTEGER NOT NULL,
         created_at INTEGER NOT NULL
       )`
    )
    .run()
  await database
    .prepare(
      `CREATE TABLE IF NOT EXISTS comparisons (
         id TEXT PRIMARY KEY,
         owner TEXT NOT NULL,
         share_code TEXT NOT NULL UNIQUE,
         title TEXT NOT NULL,
         left_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
         right_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
         change_count INTEGER NOT NULL,
         created_at INTEGER NOT NULL
       )`
    )
    .run()
  await database.prepare(`CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner, created_at DESC)`).run()
  await database.prepare(`CREATE INDEX IF NOT EXISTS idx_comparisons_owner ON comparisons(owner, created_at DESC)`).run()
}

type CacheStore = {
  match: (request: string) => Promise<Response | undefined>
  put: (request: string, response: Response) => Promise<void>
}

// Reads through the edge cache first. The free D1 tier caps row reads per day,
// so a repeated share link must not query the database again. Any failure
// returns null and the caller falls back to a friendly page instead of a 500.
export async function cachedRead<T>(site: string, key: string, run: () => Promise<T>): Promise<T | null> {
  const store = (globalThis as { caches?: { default?: CacheStore } }).caches?.default
  const cacheUrl = `https://${site}/__cache/${encodeURIComponent(key)}`
  if (store) {
    try {
      const hit = await store.match(cacheUrl)
      if (hit) return (await hit.json()) as T
    } catch {
      /* cache miss or unreadable entry */
    }
  }
  try {
    const value = await run()
    if (store) {
      try {
        await store.put(
          cacheUrl,
          new Response(JSON.stringify(value), {
            headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=604800' }
          })
        )
      } catch {
        /* storing is best effort */
      }
    }
    return value
  } catch {
    return null
  }
}
