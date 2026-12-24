import { code, db, ensureSchema } from '../db'

export const runtime = 'edge'

export async function GET(request: Request) {
  const owner = request.headers.get('x-owner') ?? ''
  if (owner.length < 8) return Response.json({ error: 'missing_owner' }, { status: 400 })

  const database = db()
  await ensureSchema(database)
  const rows = await database
    .prepare('SELECT id, title, share_code, bytes, created_at FROM documents WHERE owner = ? ORDER BY created_at DESC LIMIT 60')
    .bind(owner)
    .all<{ id: string; title: string; share_code: string; bytes: number; created_at: number }>()

  return Response.json({ documents: rows.results ?? [] })
}

export async function POST(request: Request) {
  const owner = request.headers.get('x-owner') ?? ''
  if (owner.length < 8) return Response.json({ error: 'missing_owner' }, { status: 400 })

  let body: { title?: string; json?: string; bytes?: number } = {}
  try {
    body = (await request.json()) as { title?: string; json?: string; bytes?: number }
  } catch {
    return Response.json({ error: 'bad_json' }, { status: 400 })
  }

  const text = typeof body.json === 'string' ? body.json.slice(0, 200000) : ''
  if (!text.trim()) return Response.json({ error: 'empty_json' }, { status: 400 })
  try {
    JSON.parse(text)
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 })
  }

  const database = db()
  await ensureSchema(database)

  const id = crypto.randomUUID()
  const shareCode = code()
  const now = Date.now()
  const title = (typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '') || 'JSON document'
  const bytes = Math.min(20000000, Math.max(0, Math.round(Number(body.bytes) || text.length)))

  await database
    .prepare('INSERT INTO documents (id, owner, share_code, title, json, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, owner, shareCode, title, text, bytes, now)
    .run()

  return Response.json({ id, title, share_code: shareCode, bytes, created_at: now, kind: 'document' })
}
