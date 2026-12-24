import { cachedRead, db, ensureSchema } from '../../api/db'
import { CopyButton } from '../../../src/CopyButton'
import { dict } from '../../../src/i18n'
import { check, format, sizeOf } from '../../../src/json'
import type { Lang } from '../../../src/types'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export default async function SharedDocument({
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
        <a className="btn" href={`/d/${code}${lang === 'ar' ? '' : '?lang=ar'}`}>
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

  const row = await cachedRead('brace.saiff.cyou', `d:${code}`, async () => {
    const database = db()
    await ensureSchema(database)
    return database
      .prepare('SELECT title, json, bytes, created_at FROM documents WHERE share_code = ?')
      .bind(code)
      .first<{ title: string; json: string; bytes: number; created_at: number }>()
  })

  if (!row) {
    return shell(
      <p className="mt-8 text-[12.5px]" style={{ color: 'var(--muted)' }}>
        {t.notFound}
      </p>
    )
  }

  const parsed = check(row.json)
  const pretty = parsed.ok ? format(parsed.value, '2') : row.json

  return shell(
    <>
      <h1 className="serif mt-6 text-[26px]" dir="auto">
        {row.title}
      </h1>
      <p className="code mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
        {parsed.ok ? `${sizeOf(parsed.value)} ${t.bytes}` : t.invalid} · {new Date(row.created_at).toISOString().slice(0, 10)}
      </p>
      <div className="mt-4">
        <CopyButton text={pretty} label={t.copy} copiedLabel={t.copied} />
      </div>
      <pre
        className="code mt-3 overflow-auto p-3 text-[12.5px]"
        dir="ltr"
        style={{ background: 'var(--surface)', border: '1px solid var(--line)', lineHeight: 1.6 }}
      >
        {pretty}
      </pre>
    </>
  )
}
