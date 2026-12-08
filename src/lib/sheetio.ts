import * as XLSX from 'xlsx'
import { createGridView, isFormulaError } from './formula'
import { cleanSheetName, trimRows, viewSize, type CellLooks, type SheetTab } from './grid'
import { decryptXlsx, isEncryptedXlsx } from './office-crypto'
import { readLooks, stampLooks } from './sheet-style'

const MAX_ROW = 50000
const MAX_COL = 300

export async function readSheets(buffer: ArrayBuffer, filename: string, password?: string): Promise<SheetTab[]> {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const source = ext === 'xlsx' && isEncryptedXlsx(buffer) ? decryptXlsx(buffer, password) : buffer
  const book =
    ext === 'csv'
      ? XLSX.read(decodeCsv(source), { type: 'string', cellFormula: true, cellDates: true })
      : XLSX.read(new Uint8Array(source), { type: 'array', cellFormula: true, cellDates: true })
  if (!book.SheetNames.length) return [emptyTab('工作表1')]
  const looks = ext === 'csv' ? [] : await readLooks(source.slice(0))
  return book.SheetNames.map((name, index) => {
    const rows = sheetToRows(book.Sheets[name])
    const styles = looks[index]
    return { name, rows, ...sized(rows, styles), ...(styles ? { styles } : {}) }
  })
}

export async function sheetsToBlob(sheets: SheetTab[]): Promise<Blob> {
  const book = XLSX.utils.book_new()
  const used: string[] = []
  const source = sheets.length ? sheets : [emptyTab('工作表1')]
  source.forEach((sheet, index) => {
    const name = cleanSheetName(sheet.name || `工作表${index + 1}`, used)
    used.push(name)
    XLSX.utils.book_append_sheet(book, rowsToSheet(sheet.rows), name)
  })
  const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  const styled = source.some((sheet) => sheet.styles && Object.keys(sheet.styles).length)
    ? await stampLooks(out, source)
    : out
  return new Blob([styled], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

export function rowsToCsv(rows: string[][]): string {
  const view = createGridView(rows)
  let lastR = -1
  let lastC = -1
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell !== '') {
        lastR = Math.max(lastR, r)
        lastC = Math.max(lastC, c)
      }
    })
  })
  if (lastR < 0) return '\uFEFF'
  const lines: string[] = []
  for (let r = 0; r <= lastR; r++) {
    const cells: string[] = []
    for (let c = 0; c <= lastC; c++) {
      const raw = rows[r]?.[c] ?? ''
      let value = raw
      if (raw.startsWith('=')) {
        const shown = view(r, c)
        value = shown === '#ERR' || shown === '#NAME?' ? raw : shown
      }
      cells.push(csvEscape(value))
    }
    lines.push(cells.join(','))
  }
  return `\uFEFF${lines.join('\r\n')}`
}

function sized(rows: string[][], styles?: CellLooks): { rowCount: number; colCount: number } {
  const base = viewSize(rows)
  let maxR = -1
  let maxC = -1
  for (const key of Object.keys(styles ?? {})) {
    const [r, c] = key.split(':').map(Number)
    if (Number.isInteger(r)) maxR = Math.max(maxR, r)
    if (Number.isInteger(c)) maxC = Math.max(maxC, c)
  }
  if (maxR < 0) return base
  return {
    rowCount: Math.max(base.rowCount, maxR + 1),
    colCount: Math.max(base.colCount, maxC + 1),
  }
}

function emptyTab(name: string): SheetTab {
  return { name, rows: [], ...viewSize([]) }
}

function sheetToRows(sheet: XLSX.WorkSheet | undefined): string[][] {
  if (!sheet) return []
  if (sheet['!ref']) {
    const range = XLSX.utils.decode_range(sheet['!ref'])
    if (range.e.r > MAX_ROW || range.e.c > MAX_COL) {
      throw new Error('这个表格太大（超过 5 万行或 300 列），这一版先不打开。')
    }
  }
  const rows: string[][] = []
  for (const key of Object.keys(sheet)) {
    if (key.startsWith('!')) continue
    const pos = XLSX.utils.decode_cell(key)
    if (pos.r > MAX_ROW || pos.c > MAX_COL) {
      throw new Error('这个表格太大（超过 5 万行或 300 列），这一版先不打开。')
    }
    while (rows.length <= pos.r) rows.push([])
    const row = rows[pos.r]
    while (row.length <= pos.c) row.push('')
    row[pos.c] = cellToString(sheet[key] as XLSX.CellObject)
  }
  return trimRows(rows)
}

function rowsToSheet(rows: string[][]): XLSX.WorkSheet {
  const sheet: XLSX.WorkSheet = {}
  const view = createGridView(rows)
  let maxR = -1
  let maxC = -1
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || []
    for (let c = 0; c < row.length; c++) {
      const raw = row[c] ?? ''
      if (raw === '') continue
      const addr = XLSX.utils.encode_cell({ r, c })
      if (raw.startsWith('=')) {
        const shown = view(r, c)
        const numeric = Number(shown)
        sheet[addr] = {
          t: 'n',
          f: raw.slice(1),
          v: shown !== '' && !isFormulaError(shown) && Number.isFinite(numeric) ? numeric : 0,
        }
      } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
        sheet[addr] = { t: 'n', v: Number(raw) }
      } else if (raw === 'TRUE' || raw === 'FALSE') {
        sheet[addr] = { t: 'b', v: raw === 'TRUE' }
      } else {
        sheet[addr] = { t: 's', v: raw }
      }
      if (r > maxR) maxR = r
      if (c > maxC) maxC = c
    }
  }
  sheet['!ref'] =
    maxR < 0 ? 'A1' : XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
  return sheet
}

function cellToString(cell: XLSX.CellObject | undefined): string {
  if (!cell) return ''
  if (typeof cell.f === 'string' && cell.f.trim()) {
    return cell.f.startsWith('=') ? cell.f : `=${cell.f}`
  }
  const value = cell.v
  if (value == null) return ''
  if (value instanceof Date) {
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${value.getFullYear()}-${month}-${day}`
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    const rounded = Math.round((value + Number.EPSILON) * 1e10) / 1e10
    return Object.is(rounded, -0) ? '0' : String(rounded)
  }
  return String(value)
}

function decodeCsv(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3))
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gbk').decode(bytes)
  }
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}
