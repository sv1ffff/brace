export type Issue = { message: string; line: number; column: number; position: number }

export type CheckResult = { ok: true; value: unknown } | { ok: false; issue: Issue }

function positionFrom(message: string): number | null {
  const atPosition = /at position (\d+)/.exec(message)
  if (atPosition) return Number(atPosition[1])
  return null
}

function lineColumn(text: string, position: number) {
  const upTo = text.slice(0, Math.max(0, position))
  const lines = upTo.split('\n')
  return { line: lines.length, column: lines[lines.length - 1].length + 1 }
}

/**
 * Where the first structural problem is.
 *
 * V8 reports a position for most syntax errors but not all of them: a trailing
 * comma or an unquoted word gives "Unexpected token ']', ... is not valid
 * JSON" with no position at all, and the caller was falling back to 1:1. This
 * walks the text far enough to name the character that broke it. It only runs
 * after JSON.parse has already failed, so a slightly different position is the
 * worst it can do.
 */
class Locator {
  private i = 0

  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  locate(): number | null {
    try {
      this.value()
      this.ws()
      if (this.i < this.text.length) throw this.i
      return null
    } catch (error) {
      return typeof error === 'number' ? error : null
    }
  }

  private ws() {
    while (this.i < this.text.length && ' \t\n\r'.includes(this.text[this.i])) this.i += 1
  }

  private value(): void {
    this.ws()
    const ch = this.text[this.i]
    if (ch === '{') return this.object()
    if (ch === '[') return this.array()
    if (ch === '"') return this.string()
    if (ch === '-' || (ch >= '0' && ch <= '9')) return this.number()
    for (const literal of ['true', 'false', 'null']) {
      if (this.text.startsWith(literal, this.i)) {
        this.i += literal.length
        return
      }
    }
    throw this.i
  }

  private object(): void {
    this.i += 1
    this.ws()
    if (this.text[this.i] === '}') {
      this.i += 1
      return
    }
    for (;;) {
      this.ws()
      if (this.text[this.i] !== '"') throw this.i
      this.string()
      this.ws()
      if (this.text[this.i] !== ':') throw this.i
      this.i += 1
      this.value()
      this.ws()
      const ch = this.text[this.i]
      if (ch === ',') {
        this.i += 1
        continue
      }
      if (ch === '}') {
        this.i += 1
        return
      }
      throw this.i
    }
  }

  private array(): void {
    this.i += 1
    this.ws()
    if (this.text[this.i] === ']') {
      this.i += 1
      return
    }
    for (;;) {
      this.value()
      this.ws()
      const ch = this.text[this.i]
      if (ch === ',') {
        this.i += 1
        continue
      }
      if (ch === ']') {
        this.i += 1
        return
      }
      throw this.i
    }
  }

  private string(): void {
    this.i += 1
    for (;;) {
      if (this.i >= this.text.length) throw this.i
      const ch = this.text[this.i]
      if (ch === '"') {
        this.i += 1
        return
      }
      if (ch === '\\') {
        this.i += 1
        const escape = this.text[this.i]
        if (escape === 'u') {
          const hex = this.text.slice(this.i + 1, this.i + 5)
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw this.i
          this.i += 5
          continue
        }
        if (escape === undefined || !'"\\/bfnrt'.includes(escape)) throw this.i
        this.i += 1
        continue
      }
      if (ch < ' ') throw this.i
      this.i += 1
    }
  }

  private number(): void {
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.i))
    if (!match || match[0].length === 0) throw this.i
    this.i += match[0].length
  }
}

export function check(text: string): CheckResult {
  if (!text.trim()) return { ok: false, issue: { message: 'Empty input', line: 1, column: 1, position: 0 } }
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    const direct = /line (\d+) column (\d+)/.exec(raw)
    if (direct) {
      const line = Number(direct[1])
      const column = Number(direct[2])
      const lines = text.split('\n')
      const position = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0) + column - 1
      return { ok: false, issue: { message: raw.replace(/^JSON\.parse: /, ''), line, column, position } }
    }
    const position = positionFrom(raw)
    if (position !== null) {
      const { line, column } = lineColumn(text, position)
      return { ok: false, issue: { message: raw.replace(/^JSON\.parse: /, ''), line, column, position } }
    }
    const located = new Locator(text).locate()
    if (located !== null) {
      const { line, column } = lineColumn(text, located)
      return { ok: false, issue: { message: raw.replace(/^JSON\.parse: /, ''), line, column, position: located } }
    }
    return { ok: false, issue: { message: raw.replace(/^JSON\.parse: /, ''), line: 1, column: 1, position: 0 } }
  }
}

export type Indent = '2' | '4' | 'tab' | 'min'

export function indentOf(indent: Indent) {
  if (indent === 'min') return 0
  if (indent === 'tab') return '\t'
  return indent === '4' ? 4 : 2
}

export function format(value: unknown, indent: Indent) {
  return JSON.stringify(value, null, indentOf(indent))
}

export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(source).sort((a, b) => a.localeCompare(b))) out[key] = sortKeys(source[key])
    return out
  }
  return value
}

export type ChangeKind = 'added' | 'removed' | 'changed' | 'type'

export type Change = {
  path: string
  kind: ChangeKind
  before?: unknown
  after?: unknown
}

function kindOf(value: unknown) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function preview(value: unknown) {
  if (typeof value === 'string') return value.length > 60 ? `${value.slice(0, 60)}…` : value
  if (value === undefined) return undefined
  const text = JSON.stringify(value)
  if (text === undefined) return undefined
  return text.length > 60 ? `${text.slice(0, 60)}…` : text
}

function walk(a: unknown, b: unknown, path: string, out: Change[]) {
  if (out.length > 400) return
  if (kindOf(a) !== kindOf(b)) {
    out.push({ path, kind: 'type', before: preview(a), after: preview(b) })
    return
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const max = Math.max(a.length, b.length)
    for (let i = 0; i < max; i++) {
      const childPath = `${path}[${i}]`
      if (i >= a.length) out.push({ path: childPath, kind: 'added', after: preview(b[i]) })
      else if (i >= b.length) out.push({ path: childPath, kind: 'removed', before: preview(a[i]) })
      else walk(a[i], b[i], childPath, out)
    }
    return
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const left = a as Record<string, unknown>
    const right = b as Record<string, unknown>
    const keys = new Set([...Object.keys(left), ...Object.keys(right)])
    for (const key of Array.from(keys).sort()) {
      const childPath = `${path}.${key}`
      if (!(key in left)) out.push({ path: childPath, kind: 'added', after: preview(right[key]) })
      else if (!(key in right)) out.push({ path: childPath, kind: 'removed', before: preview(left[key]) })
      else walk(left[key], right[key], childPath, out)
    }
    return
  }
  if (a !== b) out.push({ path, kind: 'changed', before: preview(a), after: preview(b) })
}

export function compare(a: unknown, b: unknown): Change[] {
  const out: Change[] = []
  walk(a, b, '$', out)
  return out
}

export function sizeOf(value: unknown) {
  const text = JSON.stringify(value)
  return text ? new Blob([text]).size : 0
}

export function countOf(value: unknown) {
  let keys = 0
  let arrays = 0
  let values = 0
  const walkAll = (node: unknown) => {
    if (Array.isArray(node)) {
      arrays += 1
      node.forEach(walkAll)
      return
    }
    if (node && typeof node === 'object') {
      for (const key of Object.keys(node as Record<string, unknown>)) {
        keys += 1
        walkAll((node as Record<string, unknown>)[key])
      }
      return
    }
    values += 1
  }
  walkAll(value)
  return { keys, arrays, values }
}
