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

export const SHEET_MAX_ROW = 100_000
export const SHEET_MAX_COL = 200

export type CellLook = { fill?: string; color?: string }
export type CellLooks = Record<string, CellLook>

export type SheetTab = {
  name: string
  rows: string[][]
  rowCount: number
  colCount: number
  styles?: CellLooks
}

export function getCell(rows: string[][], r: number, c: number): string {
  return rows[r]?.[c] ?? ''
}

export function setCell(rows: string[][], r: number, c: number, value: string): string[][] {
  const next = rows.map((row) => row.slice())
  while (next.length <= r) next.push([])
  const row = next[r]
  while (row.length <= c) row.push('')
  row[c] = value
  while (row.length && row[row.length - 1] === '') row.pop()
  next[r] = row
  while (next.length && next[next.length - 1].length === 0) next.pop()
  return next
}

export function insertRow(rows: string[][], index: number): string[][] {
  if (index >= rows.length) return rows
  const next = rows.map((row) => row.slice())
  next.splice(Math.max(0, index), 0, [])
  return next
}

export function deleteRow(rows: string[][], index: number): string[][] {
  if (index < 0 || index >= rows.length) return rows
  return rows.slice(0, index).concat(rows.slice(index + 1))
}

export function insertCol(rows: string[][], index: number): string[][] {
  let changed = false
  const next = rows.map((row) => {
    if (index >= row.length) return row
    changed = true
    const copy = row.slice()
    copy.splice(index, 0, '')
    return copy
  })
  return changed ? next : rows
}

export function deleteCol(rows: string[][], index: number): string[][] {
  let changed = false
  const next = rows.map((row) => {
    if (index < 0 || index >= row.length) return row
    changed = true
    return row.slice(0, index).concat(row.slice(index + 1))
  })
  return changed ? next : rows
}

export function clearRange(
  rows: string[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): string[][] {
  let next = rows
  const top = Math.min(r1, r2)
  const bottom = Math.max(r1, r2)
  const left = Math.min(c1, c2)
  const right = Math.max(c1, c2)
  for (let r = top; r <= bottom; r++) {
    for (let c = left; c <= right; c++) {
      if (getCell(next, r, c) !== '') next = setCell(next, r, c, '')
    }
  }
  return next
}

export function pasteBlock(
  rows: string[][],
  r: number,
  c: number,
  text: string,
): { rows: string[][]; height: number; width: number } {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  if (lines.length && lines[lines.length - 1] === '') lines.pop()
  let next = rows
  let width = 0
  lines.forEach((line, dr) => {
    const cols = line.split('\t')
    width = Math.max(width, cols.length)
    cols.forEach((value, dc) => {
      next = setCell(next, r + dr, c + dc, value)
    })
  })
  return { rows: next, height: lines.length, width }
}

export function trimRows(rows: string[][]): string[][] {
  const next = rows.map((row) => {
    const copy = row.map((cell) => cell ?? '')
    while (copy.length && copy[copy.length - 1] === '') copy.pop()
    return copy
  })
  while (next.length && next[next.length - 1].length === 0) next.pop()
  return next
}

export function viewSize(rows: string[][]): { rowCount: number; colCount: number } {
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
  const usedR = lastR + 1
  const usedC = lastC + 1
  return {
    rowCount: usedR > 300 ? usedR + 2 : Math.max(40, usedR + 12),
    colCount: usedC > 40 ? usedC + 1 : Math.max(16, usedC + 3),
  }
}

export function cleanSheetName(name: string, others: string[]): string {
  let next = name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31)
  if (!next) next = '工作表'
  const base = next
  let i = 2
  const used = new Set(others)
  while (used.has(next)) {
    const suffix = ` ${i++}`
    next = base.slice(0, 31 - suffix.length) + suffix
  }
  return next
}

export function lookKey(r: number, c: number): string {
  return `${r}:${c}`
}

export function paintLooks(
  styles: CellLooks | undefined,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  patch: { fill?: string | null; color?: string | null },
): CellLooks | undefined {
  const next: CellLooks = { ...(styles ?? {}) }
  let changed = false
  const top = Math.min(r1, r2)
  const bottom = Math.max(r1, r2)
  const left = Math.min(c1, c2)
  const right = Math.max(c1, c2)
  for (let r = top; r <= bottom; r++) {
    for (let c = left; c <= right; c++) {
      const key = lookKey(r, c)
      const prev = next[key] ?? {}
      const look: CellLook = { ...prev }
      if (patch.fill !== undefined) {
        if (patch.fill) look.fill = patch.fill
        else delete look.fill
      }
      if (patch.color !== undefined) {
        if (patch.color) look.color = patch.color
        else delete look.color
      }
      if (!look.fill && !look.color) {
        if (next[key]) {
          delete next[key]
          changed = true
        }
        continue
      }
      if (prev.fill !== look.fill || prev.color !== look.color) changed = true
      next[key] = look
    }
  }
  if (!changed) return styles
  return Object.keys(next).length ? next : undefined
}

export function shiftLooks(
  styles: CellLooks | undefined,
  axis: 'row' | 'col',
  index: number,
  delta: 1 | -1,
): CellLooks | undefined {
  if (!styles) return styles
  const next: CellLooks = {}
  let changed = false
  for (const [key, look] of Object.entries(styles)) {
    const [r, c] = key.split(':').map(Number)
    const value = axis === 'row' ? r : c
    if (delta < 0 && value === index) {
      changed = true
      continue
    }
    const shifted = value >= index ? value + delta : value
    const nr = axis === 'row' ? shifted : r
    const nc = axis === 'col' ? shifted : c
    if (nr !== r || nc !== c) changed = true
    next[lookKey(nr, nc)] = look
  }
  if (!changed) return styles
  return Object.keys(next).length ? next : undefined
}

export function cloneSheets(sheets: SheetTab[]): SheetTab[] {
  return sheets.map((sheet) => ({
    name: sheet.name,
    rowCount: sheet.rowCount,
    colCount: sheet.colCount,
    rows: sheet.rows.map((row) => row.slice()),
    styles: sheet.styles ? { ...sheet.styles } : undefined,
  }))
}

export function blankSheet(name = '工作表1'): SheetTab {
  return { name, rows: [], ...viewSize([]) }
}
