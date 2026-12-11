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

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type MutableRefObject } from 'react'
import { BrandBar } from './BrandBar'
import { FindBar } from './FindBar'
import { useCommand } from '../lib/commands'
import { nextHit, replaceLiteral, searchable, type CellPos } from '../lib/find'
import { fillCells, inFillTarget, type FillBox } from '../lib/fill'
import { addrName, createGridView, formulaFor, isFormulaError, parseAddr, type CellAddr } from '../lib/formula'
import {
  blankSheet,
  cleanSheetName,
  clearRange,
  cloneSheets,
  deleteCol,
  deleteRow,
  getCell,
  insertCol,
  insertRow,
  lookKey,
  paintLooks,
  pasteBlock,
  setCell,
  shiftList,
  shiftLooks,
  shiftMerges,
  viewSize,
  type CellEdge,
  type CellLook,
  type SheetTab,
} from '../lib/grid'
import { downloadBlob } from '../lib/download'
import { rowsToCsv, sheetsToBlob } from '../lib/sheetio'
import type { EditorApi } from '../types'

const ROW_H = 30
const HEAD_W = 52
const DEFAULT_COL = 112
const MIN_COL = 56
const MAX_COL = 480
const OVERSCAN = 8

type Pos = { r: number; c: number }
type Edit = Pos & { surface: 'cell' | 'bar' }
type GatherKind = '+' | '-' | '*' | '/' | 'SUM' | 'AVERAGE' | 'MIN' | 'MAX' | 'COUNT'
type Gather = { kind: GatherKind; target: Pos; marks: string[] }
type FillDrag = { box: FillBox; toR: number; toC: number; copy: boolean }

const FUNCTIONS = [
  { kind: 'SUM', label: '求和' },
  { kind: 'AVERAGE', label: '平均' },
  { kind: 'MAX', label: '最大' },
  { kind: 'MIN', label: '最小' },
  { kind: 'COUNT', label: '计数' },
] as const

type FunctionKind = (typeof FUNCTIONS)[number]['kind']

const GATHER_LABEL: Record<GatherKind, string> = {
  '+': '相加',
  '-': '相减',
  '*': '相乘',
  '/': '相除',
  SUM: '求和',
  AVERAGE: '平均',
  MIN: '最小',
  MAX: '最大',
  COUNT: '计数',
}

export function SheetEditor({
  initial,
  locked = false,
  apiRef,
  onDirty,
}: {
  initial: SheetTab[]
  locked?: boolean
  apiRef: MutableRefObject<EditorApi>
  onDirty: () => void
}) {
  const [sheets, setSheets] = useState(initial)
  const [active, setActive] = useState(0)
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 0 })
  const [head, setHead] = useState<Pos>({ r: 0, c: 0 })
  const [edit, setEdit] = useState<Edit | null>(null)
  const [bar, setBar] = useState('')
  const [widths, setWidths] = useState<number[]>([])
  const [renaming, setRenaming] = useState<number | null>(null)
  const [rename, setRename] = useState('')
  const [scrollTop, setScrollTop] = useState(0)
  const [viewH, setViewH] = useState(480)
  const [dragging, setDragging] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findFocus, setFindFocus] = useState<'query' | 'replace'>('query')
  const [findTick, setFindTick] = useState(0)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [findNote, setFindNote] = useState('')
  const [findScope, setFindScope] = useState<'sheet' | 'book'>('sheet')
  const [fillChoice, setFillChoice] = useState('#f6e7c1')
  const [inkChoice, setInkChoice] = useState('#8c2f2f')
  const [gather, setGather] = useState<Gather | null>(null)
  const [fillDrag, setFillDrag] = useState<FillDrag | null>(null)
  const [fnKind, setFnKind] = useState<FunctionKind>('SUM')
  const [fnOpen, setFnOpen] = useState(false)

  const sheetsRef = useRef(sheets)
  const activeRef = useRef(active)
  const anchorRef = useRef(anchor)
  const headRef = useRef(head)
  const editRef = useRef(edit)
  const draftRef = useRef('')
  const pendingRef = useRef<(Pos & { shift: boolean }) | null>(null)
  const undoRef = useRef<SheetTab[][]>([])
  const redoRef = useRef<SheetTab[][]>([])
  const headRefEl = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const findCursor = useRef<CellPos | null>(null)
  const gatherRef = useRef<Gather | null>(null)
  const fnMenuRef = useRef<HTMLDivElement>(null)
  const lastMarkRef = useRef<Pos | null>(null)
  const pickRef = useRef(false)
  gatherRef.current = gather
  const actionsRef = useRef({
    find: () => {},
    replace: () => {},
    undo: () => {},
    redo: () => {},
    selectAll: () => {},
  })
  useCommand('find', () => actionsRef.current.find())
  useCommand('replace', () => actionsRef.current.replace())
  useCommand('undo', () => actionsRef.current.undo())
  useCommand('redo', () => actionsRef.current.redo())
  useCommand('selectAll', () => actionsRef.current.selectAll())
  const widthsRef = useRef(widths)

  sheetsRef.current = sheets
  activeRef.current = active
  anchorRef.current = anchor
  headRef.current = head
  editRef.current = edit
  widthsRef.current = widths

  const sheet = sheets[active] ?? sheets[0]
  const rowCount = Math.max(1, sheet?.rowCount ?? 1)
  const colCount = Math.max(1, sheet?.colCount ?? 1)
  const view = useMemo(() => createGridView(sheet?.rows ?? []), [sheet])
  const box = norm(anchor, head)

  const colWidth = (c: number) => {
    const custom = widths[c]
    if (custom > 0) return custom
    const saved = sheet?.widths?.[c] ?? 0
    return saved > 0 ? saved : DEFAULT_COL
  }
  let tableWidth = HEAD_W
  for (let c = 0; c < colCount; c++) tableWidth += colWidth(c)
  const rowHeightOf = (r: number) => {
    const saved = sheet?.heights?.[r] ?? 0
    return saved > 0 ? saved : ROW_H
  }
  const rowTops = useMemo(() => {
    if (!sheet?.heights?.some((value) => value > 0)) return null
    const tops = [0]
    for (let r = 0; r < rowCount; r++) tops.push(tops[r] + rowHeightOf(r))
    return tops
  }, [sheet, rowCount])
  const rowTop = (r: number) => (rowTops ? rowTops[Math.min(r, rowTops.length - 1)] ?? r * ROW_H : r * ROW_H)
  const rowIndexAt = (y: number) => {
    if (!rowTops) return Math.max(0, Math.min(rowCount - 1, Math.floor(y / ROW_H)))
    let lo = 0
    let hi = rowCount - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if ((rowTops[mid] ?? 0) <= y) lo = mid
      else hi = mid - 1
    }
    return lo
  }
  const merges = useMemo(() => mergeMaps(sheet?.merges), [sheet?.merges])

  const startRow = Math.max(0, rowIndexAt(scrollTop) - OVERSCAN)
  const endRow = Math.min(rowCount, rowIndexAt(scrollTop + viewH) + OVERSCAN + 1)

  function focusGrid() {
    gridRef.current?.focus()
  }

  function rawAt(pos: Pos, source = sheetsRef.current) {
    return getCell(source[activeRef.current]?.rows ?? [], pos.r, pos.c)
  }

  function pushUndo() {
    undoRef.current = [...undoRef.current, cloneSheets(sheetsRef.current)].slice(-80)
    redoRef.current = []
  }

  function replaceSheets(next: SheetTab[]) {
    sheetsRef.current = next
    setSheets(next)
    onDirty()
  }

  function commitDraft(): SheetTab[] {
    const currentEdit = editRef.current
    const pending = pendingRef.current
    pendingRef.current = null
    if (!currentEdit) {
      if (pending) {
        choose(pending.r, pending.c, pending.shift)
        focusGrid()
      }
      return sheetsRef.current
    }
    const value = draftRef.current
    const pos = { r: currentEdit.r, c: currentEdit.c }
    editRef.current = null
    setEdit(null)
    const tab = activeRef.current
    const before = getCell(sheetsRef.current[tab]?.rows ?? [], pos.r, pos.c)
    let next = sheetsRef.current
    if (value !== before) {
      pushUndo()
      next = sheetsRef.current.map((item, index) => {
        if (index !== tab) return item
        const rows = setCell(item.rows, pos.r, pos.c, value)
        const size = viewSize(rows)
        return {
          ...item,
          rows,
          rowCount: Math.max(item.rowCount, size.rowCount, pos.r + 1),
          colCount: Math.max(item.colCount, size.colCount, pos.c + 1),
        }
      })
      replaceSheets(next)
    }
    if (pending) {
      choose(pending.r, pending.c, pending.shift)
      focusGrid()
    } else setBar(value)
    draftRef.current = pending ? rawAt(pending, next) : value
    return next
  }

  function choose(r: number, c: number, extend: boolean) {
    const pos = clamp(r, c, rowCount, colCount)
    if (extend) setHead(pos)
    else {
      setAnchor(pos)
      setHead(pos)
    }
  }

  function beginEdit(text: string, surface: 'cell' | 'bar', pos = anchorRef.current) {
    const next = { r: pos.r, c: pos.c, surface }
    draftRef.current = text
    editRef.current = next
    setEdit(next)
    setBar(text)
  }

  function cancelEdit() {
    pendingRef.current = null
    editRef.current = null
    setEdit(null)
    const raw = rawAt(anchorRef.current)
    draftRef.current = raw
    setBar(raw)
    focusGrid()
  }

  function move(dc: number, dr: number, extend = false) {
    const base = extend ? headRef.current : anchorRef.current
    choose(base.r + dr, base.c + dc, extend)
  }

  function undo() {
    if (editRef.current) {
      cancelEdit()
      return
    }
    const snap = undoRef.current.pop()
    if (!snap) return
    redoRef.current.push(cloneSheets(sheetsRef.current))
    const next = cloneSheets(snap)
    sheetsRef.current = next
    setSheets(next)
    const tab = Math.min(activeRef.current, next.length - 1)
    setActive(tab)
    const size = next[tab]
    setAnchor((pos) => clamp(pos.r, pos.c, size.rowCount, size.colCount))
    setHead((pos) => clamp(pos.r, pos.c, size.rowCount, size.colCount))
  }

  function redo() {
    if (editRef.current) cancelEdit()
    const snap = redoRef.current.pop()
    if (!snap) return
    undoRef.current.push(cloneSheets(sheetsRef.current))
    const next = cloneSheets(snap)
    sheetsRef.current = next
    setSheets(next)
  }

  function clearSelection() {
    if (editRef.current) return
    const tab = activeRef.current
    const current = sheetsRef.current[tab]
    if (!current) return
    const range = norm(anchorRef.current, headRef.current)
    const cleared = clearRange(current.rows, range.r1, range.c1, range.r2, range.c2)
    if (cleared === current.rows) return
    pushUndo()
    replaceSheets(sheetsRef.current.map((item, index) => (index === tab ? { ...item, rows: cleared } : item)))
  }

  function paintSelection(patch: { fill?: string | null; color?: string | null }) {
    const range = norm(anchorRef.current, headRef.current)
    mutateActive((item) => {
      const styles = paintLooks(item.styles, range.r1, range.c1, range.r2, range.c2, patch)
      if (styles === item.styles) return item
      return { ...item, styles }
    })
  }

  function shiftFrame(sheet: SheetTab, axis: 'row' | 'col', index: number, delta: 1 | -1): SheetTab {
    return {
      ...sheet,
      styles: shiftLooks(sheet.styles, axis, index, delta),
      widths: axis === 'col' ? shiftList(sheet.widths, index, delta) : sheet.widths,
      heights: axis === 'row' ? shiftList(sheet.heights, index, delta) : sheet.heights,
      merges: shiftMerges(sheet.merges, axis, index, delta),
    }
  }

  function mutateActive(change: (item: SheetTab) => SheetTab) {
    const base = commitDraft()
    const tab = activeRef.current
    const current = base[tab]
    if (!current) return
    const changed = change(current)
    if (changed === current) return
    pushUndo()
    replaceSheets(base.map((item, index) => (index === tab ? changed : item)))
  }

  function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.key === 'Process' || editRef.current) return
    const key = event.key
    if (gatherRef.current) {
      if (key === 'Enter') {
        event.preventDefault()
        commitGather()
        return
      }
      if (key === 'Escape') {
        event.preventDefault()
        setGather(null)
        return
      }
      if (key === '+' || key === '-' || key === '*' || key === '/') {
        event.preventDefault()
        setGather({ ...gatherRef.current, kind: key })
        return
      }
      event.preventDefault()
      return
    }
    const mod = event.ctrlKey || event.metaKey
    if (mod && key.toLowerCase() === 'a') {
      event.preventDefault()
      setAnchor({ r: 0, c: 0 })
      setHead({ r: rowCount - 1, c: colCount - 1 })
      return
    }
    if (mod && (key.toLowerCase() === 'c' || key.toLowerCase() === 'x' || key.toLowerCase() === 'v')) return
    if (key === 'F2') {
      event.preventDefault()
      beginEdit(rawAt(anchorRef.current), 'cell')
      return
    }
    if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault()
      clearSelection()
      return
    }
    if (key === 'Enter') {
      event.preventDefault()
      move(0, event.shiftKey ? -1 : 1)
      return
    }
    if (key === 'Tab') {
      event.preventDefault()
      move(event.shiftKey ? -1 : 1, 0)
      return
    }
    if (key === 'ArrowUp') return stop(event, () => move(0, -1, event.shiftKey))
    if (key === 'ArrowDown') return stop(event, () => move(0, 1, event.shiftKey))
    if (key === 'ArrowLeft') return stop(event, () => move(-1, 0, event.shiftKey))
    if (key === 'ArrowRight') return stop(event, () => move(1, 0, event.shiftKey))
    if (key === 'Home') return stop(event, () => choose(event.ctrlKey ? 0 : anchor.r, 0, event.shiftKey))
    if (key === 'End') return stop(event, () => choose(event.ctrlKey ? rowCount - 1 : anchor.r, colCount - 1, event.shiftKey))
    if (key === 'PageDown' || key === 'PageUp') {
      const page = Math.max(1, Math.floor(viewH / ROW_H) - 1)
      return stop(event, () => move(0, key === 'PageDown' ? page : -page, event.shiftKey))
    }
    if ((key === '+' || key === '-' || key === '*' || key === '/') && !mod && !event.altKey) {
      event.preventDefault()
      startGather(key)
      return
    }
    if (key.length === 1 && !mod && !event.altKey) {
      event.preventDefault()
      pickRef.current = false
      beginEdit(key, 'cell')
    }
  }

  function onEditKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.key === 'Process') return
    if (event.key === 'Escape') {
      event.preventDefault()
      cancelEdit()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      commitDraft()
      move(0, event.shiftKey ? -1 : 1)
      focusGrid()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      commitDraft()
      move(event.shiftKey ? -1 : 1, 0)
      focusGrid()
      return
    }
    if (event.key.startsWith('Arrow')) {
      const text = draftRef.current
      if (text.startsWith('=') && (pickRef.current || readyForRef(text))) {
        event.preventDefault()
        const match = /([A-Za-z]+)(\d+)$/.exec(text)
        const addr = match ? parseAddr(`${match[1]}${match[2]}`) : null
        const dr = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
        const dc = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
        const base = addr ?? anchorRef.current
        insertPoint(Math.max(0, base.r + dr), Math.max(0, base.c + dc), false)
        return
      }
      event.preventDefault()
      commitDraft()
      if (event.key === 'ArrowUp') move(0, -1)
      if (event.key === 'ArrowDown') move(0, 1)
      if (event.key === 'ArrowLeft') move(-1, 0)
      if (event.key === 'ArrowRight') move(1, 0)
      focusGrid()
    }
  }

  function onCopy(event: ClipboardEvent<HTMLDivElement>) {
    if (editRef.current) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', selectionTsv())
    if (event.type === 'cut') clearSelection()
  }

  function selectionTsv() {
    const rows = sheetsRef.current[activeRef.current]?.rows ?? []
    const range = norm(anchorRef.current, headRef.current)
    const lines: string[] = []
    for (let r = range.r1; r <= range.r2; r++) {
      const cells: string[] = []
      for (let c = range.c1; c <= range.c2; c++) cells.push(getCell(rows, r, c))
      lines.push(cells.join('\t'))
    }
    return lines.join('\n')
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    if (editRef.current) return
    const text = event.clipboardData.getData('text/plain')
    if (!text) return
    event.preventDefault()
    const tab = activeRef.current
    const current = sheetsRef.current[tab]
    if (!current) return
    const origin = anchorRef.current
    const range = norm(origin, headRef.current)
    let pasted = pasteBlock(current.rows, origin.r, origin.c, text)
    if (pasted.height <= 1 && pasted.width <= 1 && (range.r2 > range.r1 || range.c2 > range.c1)) {
      const value = getCell(pasted.rows, origin.r, origin.c)
      let rows = current.rows
      for (let r = range.r1; r <= range.r2; r++) {
        for (let c = range.c1; c <= range.c2; c++) rows = setCell(rows, r, c, value)
      }
      pasted = { rows, height: range.r2 - range.r1 + 1, width: range.c2 - range.c1 + 1 }
    }
    pushUndo()
    const size = viewSize(pasted.rows)
    replaceSheets(
      sheetsRef.current.map((item, index) => {
        if (index !== tab) return item
        return {
          ...item,
          rows: pasted.rows,
          rowCount: Math.max(item.rowCount, size.rowCount, origin.r + pasted.height),
          colCount: Math.max(item.colCount, size.colCount, origin.c + pasted.width),
        }
      }),
    )
  }

  function marksOf(keys: string[]): CellAddr[] {
    return keys.map((key) => {
      const [r, c] = key.split(':').map(Number)
      return { r, c }
    })
  }

  function startGather(kind: GatherKind) {
    commitDraft()
    const range = norm(anchorRef.current, headRef.current)
    const single = range.r1 === range.r2 && range.c1 === range.c2
    const wide = range.c2 - range.c1 > range.r2 - range.r1 && range.r1 === range.r2
    const target = single ? anchorRef.current : wide ? { r: range.r1, c: range.c2 + 1 } : { r: range.r2 + 1, c: range.c1 }
    const marks: string[] = []
    if (!single) {
      for (let r = range.r1; r <= range.r2; r++) {
        for (let c = range.c1; c <= range.c2; c++) marks.push(`${r}:${c}`)
      }
    }
    lastMarkRef.current = marks.length ? { r: range.r2, c: range.c2 } : null
    setGather({ kind, target, marks })
    focusGrid()
  }

  function toggleMark(r: number, c: number, extend: boolean) {
    const current = gatherRef.current
    if (!current) return
    if (!extend && r === current.target.r && c === current.target.c) return
    let marks = current.marks
    if (extend && lastMarkRef.current) {
      const from = lastMarkRef.current
      const box = norm(from, { r, c })
      const set = new Set(marks)
      for (let row = box.r1; row <= box.r2; row++) {
        for (let col = box.c1; col <= box.c2; col++) {
          if (row === current.target.r && col === current.target.c) continue
          set.add(`${row}:${col}`)
        }
      }
      marks = [...set]
    } else {
      const key = `${r}:${c}`
      marks = marks.includes(key) ? marks.filter((item) => item !== key) : [...marks, key]
      lastMarkRef.current = { r, c }
    }
    setGather({ ...current, marks })
  }

  function commitGather() {
    const current = gatherRef.current
    if (!current) return
    const formula = formulaFor(current.kind, marksOf(current.marks))
    setGather(null)
    if (!formula) return
    writeCell(current.target, formula)
  }

  function writeCell(pos: Pos, value: string) {
    const tab = activeRef.current
    const current = sheetsRef.current[tab]
    if (!current) return
    const rows = setCell(current.rows, pos.r, pos.c, value)
    const size = viewSize(rows)
    pushUndo()
    replaceSheets(
      sheetsRef.current.map((item, index) =>
        index === tab
          ? {
              ...item,
              rows,
              rowCount: Math.max(item.rowCount, size.rowCount, pos.r + 2),
              colCount: Math.max(item.colCount, size.colCount, pos.c + 2),
            }
          : item,
      ),
    )
    setAnchor(pos)
    setHead(pos)
  }

  function chooseFunction(kind: FunctionKind) {
    setFnKind(kind)
    setFnOpen(false)
    if (gatherRef.current?.kind === kind) commitGather()
    else startGather(kind)
  }

  function readyForRef(text: string) {
    return /[=+\-*/,(]$/.test(text.trimEnd())
  }

  function insertPoint(r: number, c: number, extend: boolean) {
    let text = draftRef.current
    const addr = addrName(r, c)
    if (extend && pickRef.current) text = text.replace(/(:\$?[A-Za-z]+\$?\d+)?$/, `:${addr}`)
    else if (pickRef.current) text = text.replace(/\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?$/, addr)
    else if (readyForRef(text)) text += addr
    else return
    pickRef.current = true
    draftRef.current = text
    setBar(text)
  }

  function onCellMouseDown(r: number, c: number, event: MouseEvent) {
    if (gatherRef.current) {
      event.preventDefault()
      focusGrid()
      toggleMark(r, c, event.shiftKey)
      return
    }
    if (editRef.current && draftRef.current.startsWith('=')) {
      event.preventDefault()
      insertPoint(r, c, event.shiftKey)
      return
    }
    if (editRef.current) {
      pendingRef.current = { r, c, shift: event.shiftKey }
      return
    }
    event.preventDefault()
    focusGrid()
    choose(r, c, event.shiftKey)
    setDragging(true)
  }

  function colLeft(index: number) {
    let x = HEAD_W
    for (let c = 0; c < index; c++) x += colWidth(c)
    return x
  }

  function cellFromPoint(clientX: number, clientY: number): Pos {
    const body = gridRef.current?.querySelector('.grid-body')
    if (!(body instanceof HTMLElement)) return anchorRef.current
    const rect = body.getBoundingClientRect()
    const y = clientY - rect.top
    const x = clientX - rect.left - HEAD_W
    const r = rowIndexAt(y)
    let left = 0
    let c = 0
    for (; c < colCount - 1; c++) {
      const width = colWidth(c)
      if (x < left + width) break
      left += width
    }
    return clamp(r, c, rowCount, colCount)
  }

  function onFillStart(event: MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    const box = norm(anchorRef.current, headRef.current)
    const move = (ev: globalThis.MouseEvent) => {
      const pos = cellFromPoint(ev.clientX, ev.clientY)
      setFillDrag({ box, toR: pos.r, toC: pos.c, copy: ev.ctrlKey })
    }
    const up = (ev: globalThis.MouseEvent) => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      const pos = cellFromPoint(ev.clientX, ev.clientY)
      const tab = activeRef.current
      const current = sheetsRef.current[tab]
      setFillDrag(null)
      focusGrid()
      if (!current) return
      const filled = fillCells(current.rows, box, pos.r, pos.c, ev.ctrlKey)
      if (!filled.length) return
      let rows = current.rows
      let maxR = box.r2
      let maxC = box.c2
      for (const cell of filled) {
        rows = setCell(rows, cell.r, cell.c, cell.value)
        maxR = Math.max(maxR, cell.r)
        maxC = Math.max(maxC, cell.c)
      }
      const size = viewSize(rows)
      pushUndo()
      replaceSheets(
        sheetsRef.current.map((item, index) =>
          index === tab
            ? {
                ...item,
                rows,
                rowCount: Math.max(item.rowCount, size.rowCount, maxR + 2),
                colCount: Math.max(item.colCount, size.colCount, maxC + 2),
              }
            : item,
        ),
      )
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  function finishRename() {
    if (renaming === null) return
    const index = renaming
    const others = sheetsRef.current.filter((_, i) => i !== index).map((item) => item.name)
    const name = cleanSheetName(rename, others)
    setRenaming(null)
    if (name === sheetsRef.current[index]?.name) return
    pushUndo()
    replaceSheets(sheetsRef.current.map((item, i) => (i === index ? { ...item, name } : item)))
  }

  apiRef.current = {
    getBlob: () => sheetsToBlob(commitDraft()),
  }

  useEffect(() => {
    if (!fnOpen) return
    const close = (event: PointerEvent) => {
      if (!fnMenuRef.current?.contains(event.target as Node)) setFnOpen(false)
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setFnOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [fnOpen])

  useEffect(() => {
    if (editRef.current) return
    if (gather) {
      const formula = formulaFor(gather.kind, marksOf(gather.marks))
      draftRef.current = formula
      setBar(formula)
      return
    }
    const raw = getCell(sheet?.rows ?? [], anchor.r, anchor.c)
    draftRef.current = raw
    setBar(raw)
  }, [sheet, anchor, gather])

  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const top = rowTop(head.r)
    const bottom = top + rowHeightOf(head.r)
    if (top < el.scrollTop) el.scrollTop = top
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight
    let left = HEAD_W
    for (let c = 0; c < head.c; c++) left += widths[c] ?? DEFAULT_COL
    const right = left + (widths[head.c] ?? DEFAULT_COL)
    if (left < el.scrollLeft + HEAD_W) el.scrollLeft = Math.max(0, left - HEAD_W)
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
    if (headRefEl.current) headRefEl.current.scrollLeft = el.scrollLeft
  }, [head, widths])

  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const watch = () => setViewH(el.clientHeight || 480)
    watch()
    const observer = new ResizeObserver(watch)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const stopDrag = () => setDragging(false)
    window.addEventListener('mouseup', stopDrag)
    return () => window.removeEventListener('mouseup', stopDrag)
  }, [])

  useEffect(() => {
    const bar = tabsRef.current
    const current = bar?.querySelector<HTMLElement>('.tab.on')
    if (!bar || !current) return
    const left = current.offsetLeft
    const right = left + current.offsetWidth
    if (left < bar.scrollLeft) bar.scrollLeft = left
    else if (right > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = right - bar.clientWidth
  }, [active, sheets])

  function hitsFor(scope: 'sheet' | 'book', source = sheetsRef.current): CellPos[] {
    if (!query) return []
    const indexes = scope === 'sheet' ? [activeRef.current] : source.map((_, index) => index)
    const hits: CellPos[] = []
    for (const sheetIndex of indexes) {
      const rows = source[sheetIndex]?.rows ?? []
      const grid = createGridView(rows)
      rows.forEach((row, r) => {
        row.forEach((raw, c) => {
          if (searchable(raw, shown(raw, grid(r, c)), query)) hits.push({ sheet: sheetIndex, r, c })
        })
      })
    }
    return hits
  }

  function revealHit(hit: CellPos) {
    findCursor.current = hit
    setActive(hit.sheet)
    setAnchor({ r: hit.r, c: hit.c })
    setHead({ r: hit.r, c: hit.c })
  }

  function findIn(scope: 'sheet' | 'book') {
    if (scope !== findScope) findCursor.current = null
    setFindScope(scope)
    commitDraft()
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const hits = hitsFor(scope)
    if (!hits.length) {
      findCursor.current = null
      setFindNote('没有找到')
      return
    }
    const here = { sheet: activeRef.current, r: anchorRef.current.r, c: anchorRef.current.c }
    const index = nextHit(hits, findCursor.current, here)
    const hit = hits[index]
    revealHit(hit)
    const where = scope === 'book' ? `${sheetsRef.current[hit.sheet]?.name ?? ''} · ` : ''
    setFindNote(`${where}第 ${index + 1} 处，共 ${hits.length} 处`)
  }

  function applyReplace(latest: SheetTab[], hits: CellPos[]): number {
    if (!query || !hits.length) return 0
    const wanted = new Set(hits.map((hit) => `${hit.sheet}:${hit.r}:${hit.c}`))
    let count = 0
    const next = latest.map((item, sheetIndex) => {
      const grid = createGridView(item.rows)
      let rows = item.rows
      item.rows.forEach((row, r) => {
        row.forEach((raw, c) => {
          if (!wanted.has(`${sheetIndex}:${r}:${c}`)) return
          const source = searchable(raw, shown(raw, grid(r, c)), query)
          if (source == null) return
          const result = replaceLiteral(source, query, replacement)
          if (!result.count || result.value === raw) return
          rows = setCell(rows, r, c, result.value)
          count += 1
        })
      })
      if (rows === item.rows) return item
      const size = viewSize(rows)
      return {
        ...item,
        rows,
        rowCount: Math.max(item.rowCount, size.rowCount),
        colCount: Math.max(item.colCount, size.colCount),
      }
    })
    if (!count) return 0
    pushUndo()
    replaceSheets(next)
    return count
  }

  function replaceOne() {
    const latest = commitDraft()
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const hits = hitsFor(findScope, latest)
    if (!hits.length) {
      setFindNote('没有找到')
      return
    }
    const cursor = findCursor.current
    const currentIndex = cursor
      ? hits.findIndex((hit) => hit.sheet === cursor.sheet && hit.r === cursor.r && hit.c === cursor.c)
      : -1
    const here = { sheet: activeRef.current, r: anchorRef.current.r, c: anchorRef.current.c }
    const index = currentIndex >= 0 ? currentIndex : nextHit(hits, null, here)
    const hit = hits[index]
    if (!applyReplace(latest, [hit])) {
      setFindNote('没有找到')
      return
    }
    const rest = hitsFor(findScope)
    const follow = rest.find(
      (item) => item.sheet > hit.sheet || (item.sheet === hit.sheet && (item.r > hit.r || (item.r === hit.r && item.c > hit.c))),
    )
    if (follow) revealHit(follow)
    else findCursor.current = null
    const where = findScope === 'book' ? '整个工作簿' : '本表'
    setFindNote(`已在${where}替换 1 处${rest.length ? `，还有 ${rest.length} 处` : ''}`)
  }

  function replaceAll() {
    const latest = commitDraft()
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const count = applyReplace(latest, hitsFor(findScope, latest))
    findCursor.current = null
    const where = findScope === 'book' ? '整个工作簿' : '本表'
    setFindNote(count ? `已在${where}替换 ${count} 处` : '没有找到')
  }

  actionsRef.current = {
    find: () => {
      setFindFocus('query')
      setFindOpen(true)
      setFindTick((tick) => tick + 1)
    },
    replace: () => {
      setFindFocus('replace')
      setFindOpen(true)
      setFindTick((tick) => tick + 1)
    },
    undo,
    redo,
    selectAll: () => {
      commitDraft()
      setAnchor({ r: 0, c: 0 })
      setHead({ r: Math.max(0, rowCount - 1), c: Math.max(0, colCount - 1) })
    },
  }

  const activeRaw = rawAt(anchor)
  const activeComputed = view(anchor.r, anchor.c)
  const unsupported = activeRaw.startsWith('=') && (activeComputed === '#ERR' || activeComputed === '#NAME?' || activeComputed === '#VALUE!')
  const summary = selectionSummary(sheet?.rows ?? [], view, box)

  return (
    <div className="editor sheet-editor">
      <div className="formula-bar">
        <div className="namebox">{addrName(anchor.r, anchor.c)}</div>
        <input
          data-role="formula"
          aria-label="公式栏"
          value={bar}
          spellCheck={false}
          onFocus={() => {
            if (editRef.current?.r === anchor.r && editRef.current.c === anchor.c) {
              beginEdit(draftRef.current, 'bar', anchor)
              return
            }
            beginEdit(rawAt(anchor), 'bar', anchor)
          }}
          onChange={(event) => {
            draftRef.current = event.target.value
            pickRef.current = false
            if (!editRef.current) beginEdit(event.target.value, 'bar', anchorRef.current)
            else setBar(event.target.value)
          }}
          onBlur={() => {
            const next = document.activeElement
            if (next instanceof HTMLElement && next.dataset.role === 'cell-editor') {
              if (editRef.current) beginEdit(draftRef.current, 'cell', editRef.current)
              return
            }
            commitDraft()
          }}
          onKeyDown={onEditKey}
        />
      </div>
      {findOpen && (
        <FindBar
          query={query}
          replacement={replacement}
          note={findNote}
          focusField={findFocus}
          focusTick={findTick}
          onQuery={(value) => {
            findCursor.current = null
            setQuery(value)
          }}
          onReplacement={setReplacement}
          onQueryKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              findIn(findScope)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setFindOpen(false)
            }
          }}
          onClose={() => setFindOpen(false)}
        >
          <button type="button" className={findScope === 'sheet' ? 'tool on' : 'tool'} onClick={() => findIn('sheet')}>
            查找本表
          </button>
          <button type="button" className={findScope === 'book' ? 'tool on' : 'tool'} onClick={() => findIn('book')}>
            查找整个工作簿
          </button>
          <button type="button" className="tool" onClick={replaceOne}>
            替换
          </button>
          <button type="button" className="tool" onClick={replaceAll}>
            全部替换
          </button>
        </FindBar>
      )}
      {unsupported && <p className="hint">此公式将原样保存，Excel 打开后仍会计算。</p>}
      {gather && <p className="hint">正在{GATHER_LABEL[gather.kind]}。点单元格勾选，Shift 可一次选中一片，Enter 完成。</p>}
      <div className={fnOpen ? 'sheet-tools menu-open' : 'sheet-tools'}>
        <div className="fn-menu" ref={fnMenuRef}>
          <button type="button" className={gather?.kind === fnKind ? 'tool on' : 'tool'} onClick={() => chooseFunction(fnKind)}>
            {GATHER_LABEL[fnKind]}
          </button>
          <button
            type="button"
            className={fnOpen ? 'tool on fn-caret' : 'tool fn-caret'}
            aria-label="选择函数"
            aria-expanded={fnOpen}
            aria-haspopup="menu"
            onClick={() => setFnOpen((open) => !open)}
          >
            <i />
          </button>
          {fnOpen && (
            <div className="fn-list" role="menu">
              {FUNCTIONS.map((item) => (
                <button key={item.kind} type="button" role="menuitem" className={fnKind === item.kind ? 'on' : undefined} onClick={() => chooseFunction(item.kind)}>
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="sep" />
        {(['+', '-', '*', '/'] as const).map((op) => (
          <button key={op} type="button" className={gather?.kind === op ? 'tool on' : 'tool'} onClick={() => (gather?.kind === op ? commitGather() : startGather(op))}>
            {op}
          </button>
        ))}
        {gather && (
          <>
            <button type="button" className="primary" onClick={commitGather}>
              完成
            </button>
            <button type="button" className="tool" onClick={() => setGather(null)}>
              取消
            </button>
          </>
        )}
        <span className="sep" />
        <button type="button" className="tool" onClick={() => mutateActive((item) => ({ ...shiftFrame(item, 'row', anchor.r, 1), rows: insertRow(item.rows, anchor.r), rowCount: item.rowCount + 1 }))}>
          插入行
        </button>
        <button type="button" className="tool" onClick={() => mutateActive((item) => item.rowCount <= 1 ? item : { ...shiftFrame(item, 'row', anchor.r, -1), rows: deleteRow(item.rows, anchor.r), rowCount: item.rowCount - 1 })}>
          删除行
        </button>
        <button type="button" className="tool" onClick={() => mutateActive((item) => ({ ...shiftFrame(item, 'col', anchor.c, 1), rows: insertCol(item.rows, anchor.c), colCount: item.colCount + 1 }))}>
          插入列
        </button>
        <button type="button" className="tool" onClick={() => mutateActive((item) => item.colCount <= 1 ? item : { ...shiftFrame(item, 'col', anchor.c, -1), rows: deleteCol(item.rows, anchor.c), colCount: item.colCount - 1 })}>
          删除列
        </button>
        <span className="sep" />
        <label className="color-tool">
          背景
          <input type="color" aria-label="背景色" value={fillChoice} onChange={(event) => setFillChoice(event.target.value)} />
        </label>
        <button type="button" className="tool" onClick={() => paintSelection({ fill: fillChoice })}>
          填充背景
        </button>
        <button type="button" className="tool" onClick={() => paintSelection({ fill: null })}>
          清除背景
        </button>
        <label className="color-tool">
          文字
          <input type="color" aria-label="文字颜色" value={inkChoice} onChange={(event) => setInkChoice(event.target.value)} />
        </label>
        <button type="button" className="tool" onClick={() => paintSelection({ color: inkChoice })}>
          文字改色
        </button>
        <button type="button" className="tool" onClick={() => paintSelection({ color: null })}>
          清除文字色
        </button>
        <button type="button" className="tool" onClick={undo}>撤销</button>
        <button type="button" className="tool" onClick={redo}>重做</button>
        <button
          type="button"
          className="tool"
          onClick={() => {
            if (findOpen) setFindOpen(false)
            else actionsRef.current.find()
          }}
        >
          查找
        </button>
        <span className="grow" />
        <button
          type="button"
          className="tool"
          onClick={() => {
            const latest = commitDraft()
            const current = latest[activeRef.current]
            if (!current) return
            downloadBlob(new Blob([rowsToCsv(current.rows)], { type: 'text/csv;charset=utf-8' }), `${current.name || '表格'}.csv`)
          }}
        >
          导出 CSV
        </button>
      </div>
      <div className="grid-frame">
        <div className="head-clip" ref={headRefEl}>
          <div className="head-row" style={{ width: tableWidth }}>
            <div className="corner" style={{ width: HEAD_W }} />
            {Array.from({ length: colCount }, (_, c) => (
              <div
                key={c}
                className={c >= box.c1 && c <= box.c2 ? 'colh on' : 'colh'}
                style={{ width: colWidth(c) }}
                onMouseDown={(event) => {
                  event.preventDefault()
                  focusGrid()
                  setAnchor({ r: 0, c })
                  setHead({ r: rowCount - 1, c })
                }}
              >
                {colName(c)}
                <i
                  className="resize"
                  onMouseDown={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    const startX = event.clientX
                    const startW = widthsRef.current[c] ?? DEFAULT_COL
                    const moveWidth = (ev: globalThis.MouseEvent) => {
                      const width = Math.min(MAX_COL, Math.max(MIN_COL, startW + ev.clientX - startX))
                      setWidths((prev) => {
                        const copy = prev.slice()
                        copy[c] = width
                        return copy
                      })
                    }
                    const up = () => {
                      window.removeEventListener('mousemove', moveWidth)
                      window.removeEventListener('mouseup', up)
                    }
                    window.addEventListener('mousemove', moveWidth)
                    window.addEventListener('mouseup', up)
                  }}
                />
              </div>
            ))}
          </div>
        </div>
        <div
          ref={gridRef}
          className="grid-scroll"
          tabIndex={0}
          aria-label="表格"
          onKeyDown={onGridKey}
          onCopy={onCopy}
          onCut={onCopy}
          onPaste={onPaste}
          onScroll={(event) => {
            const el = event.currentTarget
            setScrollTop(el.scrollTop)
            if (headRefEl.current) headRefEl.current.scrollLeft = el.scrollLeft
          }}
        >
          <div className="grid-body" style={{ width: tableWidth, height: rowTop(rowCount) }}>
            {Array.from({ length: endRow - startRow }, (_, offset) => {
              const r = startRow + offset
              const height = rowHeightOf(r)
              return (
                <div key={r} className="body-row" style={{ top: rowTop(r), width: tableWidth, height, zIndex: merges.rows.has(r) ? 2 : undefined }}>
                  <div
                    className={r >= box.r1 && r <= box.r2 ? 'rowh on' : 'rowh'}
                    style={{ width: HEAD_W, height }}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      focusGrid()
                      setAnchor({ r, c: 0 })
                      setHead({ r, c: colCount - 1 })
                    }}
                  >
                    {r + 1}
                  </div>
                  {Array.from({ length: colCount }, (_, c) => {
                    const raw = getCell(sheet?.rows ?? [], r, c)
                    const computed = view(r, c)
                    const live = edit && edit.r === r && edit.c === c
                    const text = live ? bar : shown(raw, computed)
                    const numeric = !live && isNumeric(raw, computed)
                    const selected = r >= box.r1 && r <= box.r2 && c >= box.c1 && c <= box.c2
                    const current = anchor.r === r && anchor.c === c
                    const picked = gather?.marks.includes(`${r}:${c}`)
                    const filling = fillDrag ? inFillTarget(fillDrag.box, fillDrag.toR, fillDrag.toC, r, c) : false
                    const look = sheet?.styles?.[lookKey(r, c)]
                    const span = merges.anchor.get(`${r}:${c}`)
                    const hidden = merges.hide.has(`${r}:${c}`)
                    let spanW = colWidth(c)
                    let spanH = height
                    if (span) {
                      spanW = 0
                      spanH = 0
                      for (let i = 0; i < span.cs; i++) spanW += colWidth(c + i)
                      for (let i = 0; i < span.rs; i++) spanH += rowHeightOf(r + i)
                    }
                    const className = ['cell', span ? 'merge-anchor' : '', hidden ? 'merged-skip' : '', current ? 'active' : selected ? 'range' : '', picked ? 'picked' : '', filling ? 'fill-to' : '']
                      .filter(Boolean)
                      .join(' ')
                    const body =
                      live && edit.surface === 'cell' ? (
                        <input
                          data-role="cell-editor"
                          className="cell-input"
                          value={bar}
                          autoFocus
                          aria-label={`${addrName(r, c)} 编辑`}
                          onChange={(event) => {
                            draftRef.current = event.target.value
                            pickRef.current = false
                            setBar(event.target.value)
                          }}
                          onKeyDown={onEditKey}
                          onBlur={(event) => {
                            const next = event.relatedTarget
                            if (next instanceof HTMLElement && next.dataset.role === 'formula') {
                              beginEdit(draftRef.current, 'bar', { r, c })
                              return
                            }
                            commitDraft()
                          }}
                        />
                      ) : (
                        <span className={!look?.align && numeric ? 'num' : undefined}>{text}</span>
                      )
                    return (
                      <div
                        key={c}
                        className={className}
                        style={{ width: colWidth(c), height, ...(span || hidden ? {} : lookInline(look)) }}
                        onMouseDown={(event) => onCellMouseDown(r, c, event)}
                        onMouseEnter={() => {
                          if (dragging && !editRef.current) setHead({ r, c })
                        }}
                        onDoubleClick={() => {
                          if (gatherRef.current) return
                          beginEdit(raw, 'cell', { r, c })
                        }}
                      >
                        {span ? (
                          <div className="merge-face" style={{ width: spanW, height: spanH, ...lookInline(look) }}>
                            {body}
                          </div>
                        ) : hidden ? null : (
                          body
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
            {!gather && !edit && (
              <button
                type="button"
                className="fill-handle"
                aria-label="拖动填充。按住 Ctrl 原样复制，不按则按序列递增"
                style={{ left: colLeft(box.c2) + colWidth(box.c2) - 5, top: rowTop(box.r2) + rowHeightOf(box.r2) - 5 }}
                onMouseDown={onFillStart}
              />
            )}
          </div>
        </div>
      </div>
      <div className="sheet-tabs">
        <div className="tabs" ref={tabsRef}>
          {sheets.map((item, index) =>
            renaming === index ? (
              <input
                key={item.name}
                className="tab-rename"
                value={rename}
                autoFocus
                aria-label="工作表名称"
                onChange={(event) => setRename(event.target.value)}
                onBlur={finishRename}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') finishRename()
                  if (event.key === 'Escape') setRenaming(null)
                }}
              />
            ) : (
              <button
                key={`${item.name}-${index}`}
                type="button"
                className={index === active ? 'tab on' : 'tab'}
                onClick={() => {
                  commitDraft()
                  setActive(index)
                  setAnchor({ r: 0, c: 0 })
                  setHead({ r: 0, c: 0 })
                }}
                onDoubleClick={() => {
                  setRenaming(index)
                  setRename(item.name)
                }}
              >
                {item.name}
              </button>
            ),
          )}
          <button
            type="button"
            className="tool"
            onClick={() => {
              const base = commitDraft()
              const name = cleanSheetName(`工作表${base.length + 1}`, base.map((item) => item.name))
              pushUndo()
              const next = [...base, blankSheet(name)]
              replaceSheets(next)
              setActive(next.length - 1)
              setAnchor({ r: 0, c: 0 })
              setHead({ r: 0, c: 0 })
            }}
          >
            ＋
          </button>
          <button
            type="button"
            className="tool"
            disabled={sheets.length <= 1}
            onClick={() => {
              if (sheetsRef.current.length <= 1) return
              const base = commitDraft()
              const tab = activeRef.current
              pushUndo()
              const next = base.filter((_, index) => index !== tab)
              replaceSheets(next)
              const nextActive = Math.min(tab, next.length - 1)
              setActive(nextActive)
              setAnchor({ r: 0, c: 0 })
              setHead({ r: 0, c: 0 })
            }}
          >
            删除表
          </button>
        </div>
      </div>
      <footer className="status">
        <span className="status-note">{locked ? `${summary} · 有密码，保存后仍然加密` : summary}</span>
      </footer>
      <BrandBar />
    </div>
  )
}

function stop(event: KeyboardEvent, run: () => void) {
  event.preventDefault()
  run()
}

function clamp(r: number, c: number, rowCount: number, colCount: number): Pos {
  return {
    r: Math.min(Math.max(0, r), Math.max(0, rowCount - 1)),
    c: Math.min(Math.max(0, c), Math.max(0, colCount - 1)),
  }
}

function norm(a: Pos, b: Pos) {
  return {
    r1: Math.min(a.r, b.r),
    c1: Math.min(a.c, b.c),
    r2: Math.max(a.r, b.r),
    c2: Math.max(a.c, b.c),
  }
}

function colName(index: number) {
  let n = index + 1
  let out = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

function mergeMaps(merges: SheetTab['merges']) {
  const anchor = new Map<string, { rs: number; cs: number }>()
  const hide = new Set<string>()
  const rows = new Set<number>()
  for (const merge of merges ?? []) {
    if (merge.rs < 1 || merge.cs < 1 || (merge.rs < 2 && merge.cs < 2)) continue
    anchor.set(`${merge.r}:${merge.c}`, { rs: merge.rs, cs: merge.cs })
    rows.add(merge.r)
    for (let r = merge.r; r < merge.r + merge.rs; r++) {
      for (let c = merge.c; c < merge.c + merge.cs; c++) {
        if (r === merge.r && c === merge.c) continue
        hide.add(`${r}:${c}`)
      }
    }
  }
  return { anchor, hide, rows }
}

function edgeCss(edge: CellEdge | undefined) {
  if (edge === 'double') return '3px double #000'
  if (edge === 'medium') return '2px solid #000'
  if (edge === 'thick') return '3px solid #000'
  if (edge === 'thin') return '1px solid #000'
  return undefined
}

function lookInline(look: CellLook | undefined) {
  if (!look) return {}
  return {
    background: look.fill,
    color: look.color,
    fontWeight: look.bold ? 700 : undefined,
    fontSize: look.sz ? Math.round((look.sz * 96) / 72) : undefined,
    fontFamily: look.face,
    textAlign: look.align,
    whiteSpace: look.wrap ? ('pre-wrap' as const) : undefined,
    lineHeight: look.wrap ? 1.25 : undefined,
    borderTop: edgeCss(look.top),
    borderRight: edgeCss(look.right),
    borderBottom: edgeCss(look.bottom),
    borderLeft: edgeCss(look.left),
  }
}

function shown(raw: string, computed: string) {
  if (raw.startsWith('=') && (computed === '#ERR' || computed === '#NAME?' || computed === '#VALUE!')) return raw
  return computed
}

function isNumeric(raw: string, computed: string) {
  if (!computed || isFormulaError(computed)) return false
  if (raw.startsWith('=') && shown(raw, computed) === raw) return false
  return /^-?\d+(\.\d+)?$/.test(computed)
}

function selectionSummary(
  rows: string[][],
  view: (r: number, c: number) => string,
  box: { r1: number; c1: number; r2: number; c2: number },
) {
  const countCells = (box.r2 - box.r1 + 1) * (box.c2 - box.c1 + 1)
  if (countCells <= 1) return '单击选择，双击或直接输入开始编辑'
  if (countCells > 5000) return `已选 ${countCells} 个单元格`
  let filled = 0
  let numeric = 0
  let sum = 0
  for (let r = box.r1; r <= box.r2; r++) {
    for (let c = box.c1; c <= box.c2; c++) {
      const raw = getCell(rows, r, c)
      const value = shown(raw, view(r, c))
      if (value !== '') filled += 1
      if (isNumeric(raw, view(r, c))) {
        numeric += 1
        sum += Number(view(r, c))
      }
    }
  }
  const rounded = Math.round((sum + Number.EPSILON) * 1e10) / 1e10
  return numeric > 0 ? `计数 ${filled} · 求和 ${Object.is(rounded, -0) ? '0' : String(rounded)}` : `计数 ${filled}`
}
