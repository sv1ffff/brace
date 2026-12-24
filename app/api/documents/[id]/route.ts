import { db, ensureSchema } from '../../db'

export const runtime = 'edge'

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = request.headers.get('x-owner') ?? ''
  if (owner.length < 8) return Response.json({ error: 'missing_owner' }, { status: 400 })

  const { id } = await context.params
  const database = db()
  await ensureSchema(database)

  const owned = await database.prepare('SELECT id FROM documents WHERE id = ? AND owner = ?').bind(id, owner).first<{ id: string }>()
  if (!owned) return Response.json({ error: 'not_found' }, { status: 404 })

  await database.prepare('DELETE FROM documents WHERE id = ? AND owner = ?').bind(id, owner).run()
  return Response.json({ deleted: true, id })
}
