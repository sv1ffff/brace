'use client'

import { useEffect, useMemo, useState } from 'react'
import { check, compare, countOf, format, sizeOf, sortKeys, type Change, type Indent } from './json'
import { dict } from './i18n'
import type { Lang, Saved } from './types'

const SAMPLE_A = '{"user":{"id":42,"name":"Hana Adel","roles":["admin","editor"],"active":true},"plan":"pro","seats":3}'
const SAMPLE_B = '{"user":{"id":42,"name":"Hana Adel","roles":["admin"],"active":false,"email":"hana@example.com"},"plan":"team","seats":5}'

type Comparison = { id: string; title: string; share_code: string; change_count: number; created_at: number }

const uid = () => Math.random().toString(36).slice(2, 10)

function getOwner() {
  const key = 'brace.owner'
  let owner = localStorage.getItem(key)
  if (!owner) {
    owner = `${uid()}${uid()}`
    localStorage.setItem(key, owner)
  }
  return owner
}

export default function BraceApp() {
  const [lang, setLang] = useState<Lang>('en')
  const [dark, setDark] = useState(false)
  const [mode, setMode] = useState<'format' | 'compare'>('format')
  const [indent, setIndent] = useState<Indent>('2')
  const [sorted, setSorted] = useState(false)
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [title, setTitle] = useState('')
  const [documents, setDocuments] = useState<Saved[]>([])
  const [comparisons, setComparisons] = useState<Comparison[]>([])
  const [share, setShare] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [copied, setCopied] = useState(false)
  const owner = useMemo(() => (typeof window === 'undefined' ? '' : getOwner()), [])

  const t = (k: keyof typeof dict.en) => dict[lang][k]

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  const reload = async () => {
    if (!owner) return
    const [docs, comps] = await Promise.all([
      fetch('/api/documents', { headers: { 'x-owner': owner } }).then((r) => (r.ok ? r.json() : { documents: [] })),
      fetch('/api/comparisons', { headers: { 'x-owner': owner } }).then((r) => (r.ok ? r.json() : { comparisons: [] }))
    ])
    setDocuments((docs as { documents: Saved[] }).documents ?? [])
    setComparisons((comps as { comparisons: Comparison[] }).comparisons ?? [])
  }

  useEffect(() => {
    if (!owner) return
    void reload()
  }, [owner])

  const leftCheck = useMemo(() => check(left), [left])
  const rightCheck = useMemo(() => check(right), [right])

  const formatted = useMemo(() => {
    if (!leftCheck.ok) return ''
    const value = sorted ? sortKeys(leftCheck.value) : leftCheck.value
    return format(value, indent)
  }, [leftCheck, sorted, indent])

  const changes: Change[] = useMemo(() => {
    if (!leftCheck.ok || !rightCheck.ok) return []
    return compare(leftCheck.value, rightCheck.value)
  }, [leftCheck, rightCheck])

  const counts = leftCheck.ok ? countOf(leftCheck.value) : { keys: 0, arrays: 0, values: 0 }

  const save = async () => {
    if (!owner) return
    setStatus('saving')
    setCopied(false)
    let res: Response | null = null
    try {
      if (mode === 'format') {
        if (!leftCheck.ok) return
        res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-owner': owner },
          body: JSON.stringify({ title: title || 'JSON document', json: formatted, bytes: sizeOf(leftCheck.value) })
        })
      } else {
        if (!leftCheck.ok || !rightCheck.ok) return
        res = await fetch('/api/comparisons', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-owner': owner },
          body: JSON.stringify({ title: title || 'Comparison', left, right, change_count: changes.length })
        })
      }
    } catch {
      res = null
    }
    if (!res || !res.ok) {
      setStatus('error')
      return
    }
    const created = (await res.json()) as { share_code: string; kind: string }
    setShare(`${window.location.origin}/${created.kind === 'comparison' ? 'c' : 'd'}/${created.share_code}${lang === 'ar' ? '?lang=ar' : ''}`)
    setStatus('saved')
    setTitle('')
    await reload()
  }

  const removeDocument = async (id: string) => {
    if (!owner) return
    await fetch(`/api/documents/${id}`, { method: 'DELETE', headers: { 'x-owner': owner } })
    await reload()
  }

  const removeComparison = async (id: string) => {
    if (!owner) return
    await fetch(`/api/comparisons/${id}`, { method: 'DELETE', headers: { 'x-owner': owner } })
    await reload()
  }

  const copyShare = async () => {
    if (!share) return
    try {
      await navigator.clipboard.writeText(share)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(formatted)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const canSave = mode === 'format' ? leftCheck.ok : leftCheck.ok && rightCheck.ok

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-14 pt-5 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--line)' }}>
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="serif text-[30px] leading-none">Brace</span>
          <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
            {t('tagline')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn"
            onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
            aria-label={lang === 'en' ? 'التبديل للعربية' : 'Switch to English'}
          >
            {lang === 'en' ? 'ع' : 'EN'}
          </button>
          <button type="button" className="btn" onClick={() => setDark(!dark)} aria-label={t('theme')}>
            {dark ? '☀' : '☾'}
          </button>
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn" aria-pressed={mode === 'format'} onClick={() => setMode('format')}>
          {t('format')}
        </button>
        <button type="button" className="btn" aria-pressed={mode === 'compare'} onClick={() => setMode('compare')}>
          {t('compare')}
        </button>
        <span className="mx-1 h-4 w-px" style={{ background: 'var(--line)' }} aria-hidden="true" />
        <select className="field" value={indent} onChange={(e) => setIndent(e.target.value as Indent)} aria-label={t('indent')} dir="ltr">
          <option value="2">{t('spaces2')}</option>
          <option value="4">{t('spaces4')}</option>
          <option value="tab">{t('tabs')}</option>
          <option value="min">{t('minified')}</option>
        </select>
        <button type="button" className="btn" aria-pressed={sorted} onClick={() => setSorted(!sorted)}>
          {t('sortKeys')}
        </button>
        <button type="button" className="btn" onClick={() => setLeft(SAMPLE_A)}>
          {t('sample')}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setLeft('')
            setRight('')
          }}
        >
          {t('clear')}
        </button>
      </div>

      {mode === 'format' ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <section className="panel">
            <div className="panel-head">
              <span className="label">{t('input')}</span>
              <span className="text-[10.5px]" style={{ color: leftCheck.ok ? 'var(--good)' : left ? 'var(--bad)' : 'var(--muted)' }}>
                {left ? (leftCheck.ok ? t('valid') : t('invalid')) : t('empty')}
              </span>
            </div>
            <textarea
              className="area"
              dir="ltr"
              spellCheck={false}
              value={left}
              onChange={(e) => setLeft(e.target.value)}
              placeholder='{"hello":"world"}'
              aria-label={t('input')}
            />
            {!leftCheck.ok && left ? (
              <div className="banner" dir="auto">
                <span className="code" dir="ltr">
                  {t('line')} {leftCheck.issue.line}, {t('column')} {leftCheck.issue.column}
                </span>
                {' — '}
                {leftCheck.issue.message}
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel-head">
              <span className="label">{t('output')}</span>
              <span className="code text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {leftCheck.ok
                  ? `${sizeOf(leftCheck.value)} ${t('bytes')} · ${counts.keys} ${t('keys')} · ${counts.arrays} ${t('arrays')} · ${counts.values} ${t('values')}`
                  : '—'}
              </span>
            </div>
            <pre className="area code" dir="ltr" aria-label={t('output')}>
              {formatted}
            </pre>
            <div className="flex flex-wrap items-center gap-2 border-t px-2.5 py-2" style={{ borderColor: 'var(--line)' }}>
              <button type="button" className="btn" onClick={copyOutput} disabled={!formatted}>
                {copied ? t('copied') : t('copy')}
              </button>
              <input
                className="field mix flex-1"
                dir="auto"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('titlePlaceholder')}
                aria-label={t('title')}
                maxLength={120}
              />
              <button type="button" className="btn btn-solid" onClick={save} disabled={!canSave || status === 'saving'}>
                {status === 'saving' ? t('saving') : t('save')}
              </button>
              {share ? (
                <button type="button" className="btn" onClick={copyShare}>
                  {copied ? t('copied') : t('share')}
                </button>
              ) : null}
            </div>
          </section>
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <section className="panel">
              <div className="panel-head">
                <span className="label">{t('left')}</span>
                <span className="text-[10.5px]" style={{ color: leftCheck.ok ? 'var(--good)' : left ? 'var(--bad)' : 'var(--muted)' }}>
                  {left ? (leftCheck.ok ? t('valid') : t('invalid')) : t('empty')}
                </span>
              </div>
              <textarea
                className="area"
                dir="ltr"
                spellCheck={false}
                value={left}
                onChange={(e) => setLeft(e.target.value)}
                placeholder='{"hello":"world"}'
                aria-label={t('left')}
              />
              {!leftCheck.ok && left ? (
                <div className="banner" dir="auto">
                  <span className="code" dir="ltr">
                    {t('line')} {leftCheck.issue.line}, {t('column')} {leftCheck.issue.column}
                  </span>
                  {' — '}
                  {leftCheck.issue.message}
                </div>
              ) : null}
            </section>
            <section className="panel">
              <div className="panel-head">
                <span className="label">{t('right')}</span>
                <span className="text-[10.5px]" style={{ color: rightCheck.ok ? 'var(--good)' : right ? 'var(--bad)' : 'var(--muted)' }}>
                  {right ? (rightCheck.ok ? t('valid') : t('invalid')) : t('empty')}
                </span>
              </div>
              <textarea
                className="area"
                dir="ltr"
                spellCheck={false}
                value={right}
                onChange={(e) => setRight(e.target.value)}
                placeholder='{"hello":"there"}'
                aria-label={t('right')}
              />
              {!rightCheck.ok && right ? (
                <div className="banner" dir="auto">
                  <span className="code" dir="ltr">
                    {t('line')} {rightCheck.issue.line}, {t('column')} {rightCheck.issue.column}
                  </span>
                  {' — '}
                  {rightCheck.issue.message}
                </div>
              ) : null}
            </section>
          </div>

          <section className="panel mt-3">
            <div className="panel-head">
              <span className="label">{t('diffTitle')}</span>
              <span className="code text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {leftCheck.ok && rightCheck.ok ? `${changes.length} ${t('changes')}` : '—'}
              </span>
            </div>
            <div className="max-h-[320px] overflow-auto">
              {leftCheck.ok && rightCheck.ok && changes.length === 0 ? (
                <p className="ok-banner m-2.5">{t('noChanges')}</p>
              ) : (
                <ul>
                  {changes.map((change) => (
                    <li
                      key={`${change.path}-${change.kind}`}
                      className="flex flex-wrap items-baseline gap-2 border-b px-2.5 py-1.5 text-[11.5px]"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      <span
                        className="code"
                        style={{
                          color: change.kind === 'added' ? 'var(--good)' : change.kind === 'removed' ? 'var(--bad)' : 'var(--accent)',
                          minWidth: 64
                        }}
                        dir="ltr"
                      >
                        {change.kind === 'added'
                          ? `+ ${t('added')}`
                          : change.kind === 'removed'
                            ? `− ${t('removed')}`
                            : change.kind === 'type'
                              ? `~ ${t('typeChanged')}`
                              : `~ ${t('changed')}`}
                      </span>
                      <span className="code" dir="ltr" style={{ color: 'var(--ink)' }}>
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
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t px-2.5 py-2" style={{ borderColor: 'var(--line)' }}>
              <input
                className="field mix flex-1"
                dir="auto"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('titlePlaceholder')}
                aria-label={t('title')}
                maxLength={120}
              />
              <button type="button" className="btn btn-solid" onClick={save} disabled={!canSave || status === 'saving'}>
                {status === 'saving' ? t('saving') : t('save')}
              </button>
              {share ? (
                <button type="button" className="btn" onClick={copyShare}>
                  {copied ? t('copied') : t('share')}
                </button>
              ) : null}
            </div>
          </section>
        </>
      )}

      {status === 'error' ? (
        <p className="mt-2 text-[11px]" style={{ color: 'var(--bad)' }}>
          {t('errSave')}
        </p>
      ) : null}

      <p className="mt-3 text-[11px]" style={{ color: 'var(--muted)' }}>
        {t('hint')}
      </p>

      <section className="mt-7">
        <p className="label">
          {t('savedList')} · {t('documents')}
        </p>
        {documents.length === 0 ? (
          <p className="mt-2 text-[12px]" style={{ color: 'var(--muted)' }}>
            {t('emptyList')}
          </p>
        ) : (
          <ul className="mt-1">
            {documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2" style={{ borderColor: 'var(--line)' }}>
                <div className="min-w-0">
                  <p className="mix truncate text-[12.5px]" dir="auto">
                    {doc.title}
                  </p>
                  <p className="code text-[11px]" style={{ color: 'var(--muted)' }}>
                    {doc.bytes} {t('bytes')} · {new Date(doc.created_at).toISOString().slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a className="btn" href={`/d/${doc.share_code}${lang === 'ar' ? '?lang=ar' : ''}`} target="_blank" rel="noreferrer">
                    {t('open')}
                  </a>
                  <button type="button" className="btn" onClick={() => removeDocument(doc.id)}>
                    {t('delete')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <p className="label">
          {t('savedList')} · {t('comparisons')}
        </p>
        {comparisons.length === 0 ? (
          <p className="mt-2 text-[12px]" style={{ color: 'var(--muted)' }}>
            {t('emptyList')}
          </p>
        ) : (
          <ul className="mt-1">
            {comparisons.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2" style={{ borderColor: 'var(--line)' }}>
                <div className="min-w-0">
                  <p className="mix truncate text-[12.5px]" dir="auto">
                    {item.title}
                  </p>
                  <p className="code text-[11px]" style={{ color: 'var(--muted)' }}>
                    {item.change_count} {t('changes')} · {new Date(item.created_at).toISOString().slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a className="btn" href={`/c/${item.share_code}${lang === 'ar' ? '?lang=ar' : ''}`} target="_blank" rel="noreferrer">
                    {t('open')}
                  </a>
                  <button type="button" className="btn" onClick={() => removeComparison(item.id)}>
                    {t('delete')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer
        className="mt-8 flex flex-wrap items-baseline justify-between gap-2 border-t pt-3 text-[11px]"
        style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <span>{t('footer')}</span>
        <span className="code" dir="ltr">
          MIT · Saif Fikry
        </span>
      
        <div
          dir="ltr"
          className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[9.5px] uppercase tracking-[0.16em] text-[var(--muted)]"
        >
          <a href="https://saiff.cyou" target="_blank" rel="noopener noreferrer" className="hover:opacity-80">
            Developed by Saif Fikry
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="https://instagram.com/ostrevon"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Powered by Ostrevon"
            className="inline-flex items-center gap-1.5 hover:opacity-80"
          >
            <span>Powered by</span>
            <span
              aria-hidden="true"
              className="inline-block h-[11px] w-[70px]"
              style={{
                backgroundColor: 'currentColor',
                WebkitMaskImage: 'url(/ostrevon-wordmark.svg)',
                maskImage: 'url(/ostrevon-wordmark.svg)',
                WebkitMaskRepeat: 'no-repeat',
                maskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
                maskPosition: 'center',
                WebkitMaskSize: 'contain',
                maskSize: 'contain'
              }}
            />
          </a>
        </div>
      </footer>
    </div>
  )
}
