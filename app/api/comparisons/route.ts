import { code, db, ensureSchema } from '../db'

export const runtime = 'edge'

export async function GET(request: Request) {
  const owner = request.headers.get('x-owner') ?? ''
  if (owner.length < 8) return Response.json({ error: 'missing_owner' }, { status: 400 })

  const database = db()
  await ensureSchema(database)
  const rows = await database
    .prepare('SELECT id, title, share_code, change_count, created_at FROM comparisons WHERE owner = ? ORDER BY created_at DESC LIMIT 60')
    .bind(owner)
    .all<{ id: string; title: string; share_code: string; change_count: number; created_at: number }>()

  return Response.json({ comparisons: rows.results ?? [] })
}

export async function POST(request: Request) {
  const owner = request.headers.get('x-owner') ?? ''
  if (owner.length < 8) return Response.json({ error: 'missing_owner' }, { status: 400 })

  let body: { title?: string; left?: string; right?: string; change_count?: number } = {}
  try {
    body = (await request.json()) as { title?: string; left?: string; right?: string; change_count?: number }
  } catch {
    return Response.json({ error: 'bad_json' }, { status: 400 })
  }

  const left = typeof body.left === 'string' ? body.left.slice(0, 200000) : ''
  const right = typeof body.right === 'string' ? body.right.slice(0, 200000) : ''
  for (const side of [left, right]) {
    if (!side.trim()) return Response.json({ error: 'empty_side' }, { status: 400 })
    try {
      JSON.parse(side)
    } catch {
      return Response.json({ error: 'invalid_json' }, { status: 400 })
    }
  }

  const database = db()
  await ensureSchema(database)

  const now = Date.now()
  const title = (typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '') || 'Comparison'
  const leftId = crypto.randomUUID()
  const rightId = crypto.randomUUID()
  const comparisonId = crypto.randomUUID()
  const shareCode = code()
  const changeCount = Math.min(100000, Math.max(0, Math.round(Number(body.change_count) || 0)))

  await database.batch([
    database
      .prepare('INSERT INTO documents (id, owner, share_code, title, json, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(leftId, owner, code(), `${title} · A`, left, left.length, now),
    database
      .prepare('INSERT INTO documents (id, owner, share_code, title, json, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(rightId, owner, code(), `${title} · B`, right, right.length, now),
    database
      .prepare(
        'INSERT INTO comparisons (id, owner, share_code, title, left_id, right_id, change_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(comparisonId, owner, shareCode, title, leftId, rightId, changeCount, now)
  ])

  return Response.json({ id: comparisonId, title, share_code: shareCode, change_count: changeCount, created_at: now, kind: 'comparison' })
}
