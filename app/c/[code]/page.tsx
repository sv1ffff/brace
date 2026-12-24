import { cachedRead, db, ensureSchema } from '../../api/db'
import { dict } from '../../../src/i18n'
import { check, compare, type Change } from '../../../src/json'
import type { Lang } from '../../../src/types'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export default async function SharedComparison({
  params,
  searchParams
}: {
  params: Promise<{ code: string }>
  searchParams: Promise<{ lang?: string }>
}) {
  const { code } = await params
  const sp = await searchParams
  const lang: Lang = sp?.lang === 'ar' ? 'ar' : 'en'
  const t = dict[lang]

  const shell = (children: React.ReactNode) => (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-[880px] px-4 py-7 sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <a href="/" className="serif text-[24px]">
          Brace
        </a>
        <a className="btn" href={`/c/${code}${lang === 'ar' ? '' : '?lang=ar'}`}>
          {lang === 'ar' ? 'EN' : 'ع'}
        </a>
      </div>
      {children}
    </main>
  )

  if (!/^[a-z0-9]{8}$/.test(code)) {
    return shell(
      <p className="mt-8 text-[12.5px]" style={{ color: 'var(--muted)' }}>
        {t.notFound}
      </p>
    )
  }

  const row = await cachedRead('brace.saiff.cyou', `c:${code}`, async () => {
    const database = db()
    await ensureSchema(database)
    return database
      .prepare(
        `SELECT c.title, c.change_count, c.created_at, a.json AS left_json, b.json AS right_json
           FROM comparisons c
           JOIN documents a ON a.id = c.left_id
           JOIN documents b ON b.id = c.right_id
          WHERE c.share_code = ?`
      )
      .bind(code)
      .first<{ title: string; change_count: number; created_at: number; left_json: string; right_json: string }>()
  })

  if (!row) {
    return shell(
      <p className="mt-8 text-[12.5px]" style={{ color: 'var(--muted)' }}>
        {t.notFound}
      </p>
    )
  }

  const left = check(row.left_json)
  const right = check(row.right_json)
  const changes: Change[] = left.ok && right.ok ? compare(left.value, right.value) : []

  return shell(
    <>
      <h1 className="serif mt-6 text-[26px]" dir="auto">
        {row.title}
      </h1>
      <p className="code mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
        {changes.length} {t.changes} · {new Date(row.created_at).toISOString().slice(0, 10)}
      </p>
      {changes.length === 0 ? (
        <p className="ok-banner mt-4">{t.noChanges}</p>
      ) : (
        <ul className="mt-4" style={{ border: '1px solid var(--line)' }}>
          {changes.map((change) => (
            <li
              key={`${change.path}-${change.kind}`}
              className="flex flex-wrap items-baseline gap-2 border-b px-2.5 py-1.5 text-[11.5px]"
              style={{ borderColor: 'var(--line)' }}
            >
              <span
                className="code"
                dir="ltr"
                style={{
                  color: change.kind === 'added' ? 'var(--good)' : change.kind === 'removed' ? 'var(--bad)' : 'var(--accent)',
                  minWidth: 64
                }}
              >
                {change.kind === 'added'
                  ? `+ ${t.added}`
                  : change.kind === 'removed'
                    ? `− ${t.removed}`
                    : change.kind === 'type'
                      ? `~ ${t.typeChanged}`
                      : `~ ${t.changed}`}
              </span>
              <span className="code" dir="ltr">
                {change.path}
              </span>
              {change.before !== undefined ? (
                <span className="code" dir="ltr" style={{ color: 'var(--muted)' }}>
                  {String(change.before)}
                </span>
              ) : null}
              {change.after !== undefined ? (
                <span className="code" dir="ltr" style={{ color: 'var(--good)' }}>
                  → {String(change.after)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
