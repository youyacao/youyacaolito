/*
 * Copyright (c) 2026 成都市一颗优雅草科技有限公司
 * 官方网站: www.youyacao.com
 *
 * 作者: 成都市一颗优雅草科技有限公司
 * 本项目参与组员: 卓伊凡
 * 卓伊凡抖音号：zhuoivan
 * 联系邮箱: 422108995@qq.com
 * 所属企业: 成都市一颗优雅草科技有限公司
 * 优雅草开源QQ交流群：929353806
 */

export type CellAddr = { r: number; c: number }

const ERRORS = new Set(['#ERR', '#DIV/0!', '#CYCLE!', '#VALUE!', '#REF!', '#NAME?', '#N/A'])

export function isFormulaError(value: string): boolean {
  return ERRORS.has(value)
}

export function colToIndex(col: string): number {
  let n = 0
  for (const ch of col.toUpperCase()) {
    if (ch < 'A' || ch > 'Z') return -1
    n = n * 26 + (ch.charCodeAt(0) - 64)
  }
  return n - 1
}

export function indexToCol(index: number): string {
  let n = index + 1
  let out = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

export function parseAddr(token: string): CellAddr | null {
  const match = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(token.trim())
  if (!match) return null
  const c = colToIndex(match[1])
  const r = Number(match[2]) - 1
  if (c < 0 || c > 2000 || !Number.isInteger(r) || r < 0 || r > 200000) return null
  return { r, c }
}

export function addrName(r: number, c: number): string {
  return `${indexToCol(c)}${r + 1}`
}

export function shiftFormula(formula: string, dr: number, dc: number): string {
  if (!formula.startsWith('=') || (dr === 0 && dc === 0)) return formula
  return formula.replace(/(\$?)([A-Za-z]+)(\$?)(\d+)/g, (all, colLock: string, col: string, rowLock: string, rowText: string) => {
    const c = colToIndex(col)
    const r = Number(rowText) - 1
    if (c < 0 || !Number.isInteger(r)) return all
    const nextC = colLock ? c : c + dc
    const nextR = rowLock ? r : r + dr
    if (nextC < 0 || nextR < 0) return '#REF!'
    return `${colLock}${indexToCol(nextC)}${rowLock}${nextR + 1}`
  })
}

export function formatRefs(cells: CellAddr[]): string {
  const uniq = new Map<string, CellAddr>()
  for (const cell of cells) uniq.set(`${cell.r}:${cell.c}`, cell)
  const list = [...uniq.values()]
  if (!list.length) return ''
  let minR = list[0].r
  let maxR = list[0].r
  let minC = list[0].c
  let maxC = list[0].c
  for (const cell of list) {
    minR = Math.min(minR, cell.r)
    maxR = Math.max(maxR, cell.r)
    minC = Math.min(minC, cell.c)
    maxC = Math.max(maxC, cell.c)
  }
  if (list.length === (maxR - minR + 1) * (maxC - minC + 1)) {
    if (list.length === 1) return addrName(minR, minC)
    return `${addrName(minR, minC)}:${addrName(maxR, maxC)}`
  }
  list.sort((a, b) => a.r - b.r || a.c - b.c)
  return list.map((cell) => addrName(cell.r, cell.c)).join(',')
}

export function formulaFor(kind: string, cells: CellAddr[]): string {
  const uniq = new Map<string, CellAddr>()
  for (const cell of cells) uniq.set(`${cell.r}:${cell.c}`, cell)
  const list = [...uniq.values()].sort((a, b) => a.r - b.r || a.c - b.c)
  if (!list.length) return ''
  if (kind === '+' || kind === '-' || kind === '*' || kind === '/') {
    return `=${list.map((cell) => addrName(cell.r, cell.c)).join(kind)}`
  }
  const name = kind.toUpperCase()
  return `=${name}(${formatRefs(list)})`
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '#ERR'
  const rounded = Math.round((value + Number.EPSILON) * 1e10) / 1e10
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

function toNum(value: string): number | string {
  if (isFormulaError(value)) return value
  const text = value.trim()
  if (text === '') return 0
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text)
  return '#VALUE!'
}

function cellsInRange(
  a: CellAddr,
  b: CellAddr,
  cell: (r: number, c: number) => string,
): string[] {
  const r1 = Math.min(a.r, b.r)
  const r2 = Math.max(a.r, b.r)
  const c1 = Math.min(a.c, b.c)
  const c2 = Math.max(a.c, b.c)
  const count = (r2 - r1 + 1) * (c2 - c1 + 1)
  if (count > 20000) return ['#ERR']
  const values: string[] = []
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) values.push(cell(r, c))
  }
  return values
}

function numbersOf(values: string[]): { error?: string; nums: number[] } {
  const nums: number[] = []
  for (const value of values) {
    if (value === '') continue
    if (isFormulaError(value)) return { error: value, nums }
    const text = value.trim()
    if (/^-?\d+(\.\d+)?$/.test(text)) nums.push(Number(text))
  }
  return { nums }
}

function minOf(nums: number[]): number {
  let min = nums[0]
  for (const n of nums) if (n < min) min = n
  return min
}

function maxOf(nums: number[]): number {
  let max = nums[0]
  for (const n of nums) if (n > max) max = n
  return max
}

class Parser {
  private i = 0
  private depth = 0

  constructor(
    private readonly s: string,
    private readonly cell: (r: number, c: number) => string,
  ) {}

  parse(): string {
    this.skip()
    if (this.i >= this.s.length) return '#ERR'
    const value = this.expr()
    if (isFormulaError(value)) return value
    this.skip()
    if (this.i < this.s.length) return '#ERR'
    return value
  }

  private expr(): string {
    if (this.depth >= 100) return '#ERR'
    this.depth++
    try {
      return this.addSub()
    } finally {
      this.depth--
    }
  }

  private addSub(): string {
    let left = this.mulDiv()
    if (isFormulaError(left)) return left
    for (;;) {
      this.skip()
      const op = this.s[this.i]
      if (op !== '+' && op !== '-') break
      this.i++
      const right = this.mulDiv()
      if (isFormulaError(right)) return right
      const a = toNum(left)
      const b = toNum(right)
      if (typeof a === 'string') return a
      if (typeof b === 'string') return b
      left = formatNum(op === '+' ? a + b : a - b)
    }
    return left
  }

  private mulDiv(): string {
    let left = this.factor()
    if (isFormulaError(left)) return left
    for (;;) {
      this.skip()
      const op = this.s[this.i]
      if (op !== '*' && op !== '/') break
      this.i++
      const right = this.factor()
      if (isFormulaError(right)) return right
      const a = toNum(left)
      const b = toNum(right)
      if (typeof a === 'string') return a
      if (typeof b === 'string') return b
      if (op === '/' && b === 0) return '#DIV/0!'
      left = formatNum(op === '*' ? a * b : a / b)
    }
    return left
  }

  private factor(): string {
    this.skip()
    const ch = this.s[this.i]
    if (!ch) return '#ERR'
    if (ch === '+' || ch === '-') {
      this.i++
      const value = this.factor()
      if (ch === '+') return value
      if (isFormulaError(value)) return value
      const n = toNum(value)
      if (typeof n === 'string') return n
      return formatNum(-n)
    }
    if (ch === '(') {
      this.i++
      const value = this.expr()
      this.skip()
      if (this.s[this.i] !== ')') return isFormulaError(value) ? value : '#ERR'
      this.i++
      return value
    }
    if (ch >= '0' && ch <= '9') return this.readNumber() ?? '#ERR'
    if (/[A-Za-z$]/.test(ch)) return this.atom()
    return '#ERR'
  }

  private atom(): string {
    const name = this.readName()
    if (!name) return '#ERR'
    this.skip()
    if (this.s[this.i] === '(') {
      this.i++
      const values = this.argList()
      return this.call(name, values)
    }
    const addr = parseAddr(name)
    if (!addr) return '#NAME?'
    return this.cell(addr.r, addr.c)
  }

  private argList(): string[] {
    this.skip()
    if (this.s[this.i] === ')') {
      this.i++
      return []
    }
    const values: string[] = []
    for (;;) {
      values.push(...this.argValue())
      this.skip()
      if (this.s[this.i] === ',') {
        this.i++
        continue
      }
      if (this.s[this.i] === ')') {
        this.i++
        break
      }
      return ['#ERR']
    }
    return values
  }

  private argValue(): string[] {
    const start = this.i
    this.skip()
    const name = this.readName()
    this.skip()
    if (name && this.s[this.i] === ':') {
      const left = parseAddr(name)
      this.i++
      const rightName = this.readName()
      const right = rightName ? parseAddr(rightName) : null
      if (!left || !right) return ['#ERR']
      return cellsInRange(left, right, this.cell)
    }
    this.i = start
    return [this.expr()]
  }

  private call(name: string, values: string[]): string {
    const fn = name.replace(/\$/g, '').toUpperCase()
    if (values.includes('#ERR') && values.length === 1 && values[0] === '#ERR') return '#ERR'
    if (fn === 'ABS') {
      if (values.length !== 1) return '#ERR'
      if (isFormulaError(values[0])) return values[0]
      const n = toNum(values[0])
      return typeof n === 'string' ? n : formatNum(Math.abs(n))
    }
    if (fn === 'ROUND') {
      if (values.length !== 2) return '#ERR'
      if (isFormulaError(values[0])) return values[0]
      if (isFormulaError(values[1])) return values[1]
      const n = toNum(values[0])
      const d = toNum(values[1])
      if (typeof n === 'string') return n
      if (typeof d === 'string') return d
      const factor = 10 ** Math.trunc(d)
      if (!Number.isFinite(factor) || factor === 0) return formatNum(n)
      return formatNum(Math.round(n * factor) / factor)
    }
    if (fn !== 'SUM' && fn !== 'AVERAGE' && fn !== 'MIN' && fn !== 'MAX' && fn !== 'COUNT') {
      return '#NAME?'
    }
    const { error, nums } = numbersOf(values)
    if (error) return error
    if (fn === 'COUNT') return String(nums.length)
    if (fn === 'AVERAGE') {
      if (!nums.length) return '#DIV/0!'
      return formatNum(nums.reduce((a, b) => a + b, 0) / nums.length)
    }
    if (!nums.length) return '0'
    if (fn === 'MIN') return formatNum(minOf(nums))
    if (fn === 'MAX') return formatNum(maxOf(nums))
    return formatNum(nums.reduce((a, b) => a + b, 0))
  }

  private readName(): string | null {
    this.skip()
    const start = this.i
    if (!/[A-Za-z$]/.test(this.s[this.i] || '')) return null
    while (/[A-Za-z$]/.test(this.s[this.i] || '')) this.i++
    while (/[0-9]/.test(this.s[this.i] || '')) this.i++
    return this.s.slice(start, this.i)
  }

  private readNumber(): string | null {
    const match = /^(\d+(?:\.\d+)?)/.exec(this.s.slice(this.i))
    if (!match) return null
    this.i += match[1].length
    return match[1]
  }

  private skip() {
    while (this.s[this.i] === ' ' || this.s[this.i] === '\n' || this.s[this.i] === '\t') this.i++
  }
}

function evaluate(input: string, cell: (r: number, c: number) => string): string {
  return new Parser(input, cell).parse()
}

export function createGridView(rows: string[][]): (r: number, c: number) => string {
  const memo = new Map<string, string>()
  const visiting = new Set<string>()
  let depth = 0

  function display(r: number, c: number): string {
    if (r < 0 || c < 0) return ''
    const key = `${r}:${c}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    if (visiting.has(key) || depth > 400) return '#CYCLE!'
    const src = rows[r]?.[c] ?? ''
    if (!src.startsWith('=')) {
      memo.set(key, src)
      return src
    }
    visiting.add(key)
    depth++
    let out = '#ERR'
    try {
      out = evaluate(src.slice(1), display)
    } catch {
      out = '#ERR'
    } finally {
      depth--
      visiting.delete(key)
    }
    memo.set(key, out)
    return out
  }

  return display
}
