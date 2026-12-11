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

import CFB from 'cfb'
import { SHEET_MAX_COL, SHEET_MAX_ROW, lookVisible, type CellEdge, type CellLook, type CellLooks, type CellMerge } from './grid'

export type SheetFrame = {
  styles?: CellLooks
  widths?: number[]
  heights?: number[]
  merges?: CellMerge[]
}

type FontInfo = { bold: boolean; sz: number; color?: string; face: string }
type XfInfo = CellLook

const INDEXED = [
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
  '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
  '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF',
  '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696',
  '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333',
]

export async function readXlsFrames(buffer: ArrayBuffer): Promise<SheetFrame[]> {
  let book: Uint8Array | undefined
  try {
    const cfb = CFB.read(new Uint8Array(buffer), { type: 'array' })
    const entry = CFB.find(cfb, '/Workbook') || CFB.find(cfb, '/Book')
    const content = entry?.content
    book = content instanceof Uint8Array ? content : content ? new Uint8Array(content) : undefined
  } catch {
    return []
  }
  if (!book) return []
  const palette = INDEXED.slice()
  const fonts: FontInfo[] = []
  const xfs: XfInfo[] = []
  const frames: SheetFrame[] = []
  let frame: SheetFrame | null = null
  let offset = 0
  while (offset + 4 <= book.length) {
    const type = u16(book, offset)
    const length = u16(book, offset + 2)
    const body = book.subarray(offset + 4, offset + 4 + length)
    offset += 4 + length
    if (type === 0x0809) {
      const kind = u16(body, 2)
      if (kind === 0x0010) {
        frame = {}
        frames.push(frame)
      } else frame = null
      continue
    }
    if (type === 0x0092) readPalette(body, palette)
    else if (type === 0x0031) pushFont(fonts, readFont(body, palette))
    else if (type === 0x00e0) xfs.push(readXf(body, fonts, palette))
    else if (frame) readSheetRecord(frame, type, body, xfs)
  }
  return frames.map(compactFrame)
}

function pushFont(fonts: FontInfo[], font: FontInfo) {
  if (fonts.length === 4) fonts.push({ bold: false, sz: 11, face: '宋体' })
  fonts.push(font)
}

function readSheetRecord(frame: SheetFrame, type: number, body: Uint8Array, xfs: XfInfo[]) {
  if (type === 0x0208) {
    const row = u16(body, 0)
    const flags = body[12] ?? 0
    if ((flags & 0x40) && row <= SHEET_MAX_ROW) {
      const points = u16(body, 6) / 20
      if (points > 0 && points < 400) {
        const heights = frame.heights ?? []
        heights[row] = Math.round((points * 96) / 72)
        frame.heights = heights
      }
    }
    return
  }
  if (type === 0x007d) {
    const first = u16(body, 0)
    const last = u16(body, 2)
    const coldx = u16(body, 4)
    if (last - first > 20 || first > SHEET_MAX_COL) return
    const px = excelWidthToPx(coldx / 256)
    const widths = frame.widths ?? []
    const end = Math.min(last, SHEET_MAX_COL)
    for (let col = first; col <= end; col++) widths[col] = px
    frame.widths = widths
    return
  }
  if (type === 0x00e5) {
    const count = u16(body, 0)
    const merges = frame.merges ?? []
    for (let index = 0; index < count; index++) {
      const at = 2 + index * 8
      const r1 = u16(body, at)
      const r2 = u16(body, at + 2)
      const c1 = u16(body, at + 4)
      const c2 = u16(body, at + 6)
      if (r2 < r1 || c2 < c1 || r1 > SHEET_MAX_ROW || c1 > SHEET_MAX_COL) continue
      merges.push({ r: r1, c: c1, rs: Math.min(r2, SHEET_MAX_ROW) - r1 + 1, cs: Math.min(c2, SHEET_MAX_COL) - c1 + 1 })
    }
    frame.merges = merges
    return
  }
  const mark = (row: number, col: number, index: number) => {
    if (row > SHEET_MAX_ROW || col > SHEET_MAX_COL) return
    const look = xfs[index]
    if (!lookVisible(look)) return
    const styles = frame.styles ?? {}
    styles[`${row}:${col}`] = look
    frame.styles = styles
  }
  if (type === 0x0201 || type === 0x027e || type === 0x00fd || type === 0x0203 || type === 0x0006 || type === 0x0205) {
    if (body.length < 6) return
    mark(u16(body, 0), u16(body, 2), u16(body, 4))
    return
  }
  if (type === 0x00be) {
    const row = u16(body, 0)
    const col = u16(body, 2)
    const count = Math.floor((body.length - 6) / 2)
    for (let index = 0; index < count; index++) mark(row, col + index, u16(body, 4 + index * 2))
    return
  }
  if (type === 0x00bd) {
    const row = u16(body, 0)
    const col = u16(body, 2)
    const count = Math.floor((body.length - 6) / 6)
    for (let index = 0; index < count; index++) mark(row, col + index, u16(body, 4 + index * 6))
  }
}

function readFont(body: Uint8Array, palette: string[]): FontInfo {
  const sz = Math.round((u16(body, 0) / 20) * 10) / 10
  const colorIndex = u16(body, 4)
  const weight = u16(body, 6)
  return {
    bold: weight >= 700,
    sz: sz > 0 ? sz : 11,
    color: colorIndex < 64 ? paletteColor(palette, colorIndex) : undefined,
    face: readShortName(body, 14),
  }
}

function readXf(body: Uint8Array, fonts: FontInfo[], palette: string[]): XfInfo {
  const font = fonts[u16(body, 0)]
  const a = u32(body, 6)
  const b = u32(body, 10)
  const c = u32(body, 14)
  const fore = u16(body, 18) & 0x7f
  const pattern = c >>> 26
  const align = a & 0x07
  const look: CellLook = {}
  if (font?.bold) look.bold = true
  if (font?.sz && font.sz !== 11) look.sz = font.sz
  if (font?.face && font.face !== 'Calibri' && font.face !== '宋体') look.face = font.face
  if (font?.color && font.color !== '#000000') look.color = font.color
  if (align === 2) look.align = 'center'
  else if (align === 3) look.align = 'right'
  else if (align === 1) look.align = 'left'
  if ((a >> 3) & 0x01) look.wrap = true
  const edge = (style: number): CellEdge | undefined => {
    if (!style) return undefined
    if (style === 2) return 'medium'
    if (style === 5) return 'thick'
    if (style === 6) return 'double'
    return 'thin'
  }
  look.left = edge(b & 0x0f)
  look.right = edge((b >> 4) & 0x0f)
  look.top = edge((b >> 8) & 0x0f)
  look.bottom = edge((b >> 12) & 0x0f)
  if (pattern === 1) {
    const fill = paletteColor(palette, fore)
    if (fill && fill !== '#000000') look.fill = fill
  }
  return look
}

function readPalette(body: Uint8Array, palette: string[]) {
  const count = Math.min(u16(body, 0), 56)
  for (let index = 0; index < count; index++) {
    const at = 2 + index * 4
    const red = body[at] ?? 0
    const green = body[at + 1] ?? 0
    const blue = body[at + 2] ?? 0
    palette[8 + index] = hexByte(red) + hexByte(green) + hexByte(blue)
  }
}

function readShortName(body: Uint8Array, offset: number): string {
  if (offset + 2 > body.length) return ''
  const count = body[offset] ?? 0
  const wide = (body[offset + 1] ?? 0) & 1
  const start = offset + 2
  const bytes = body.subarray(start, start + count * (wide ? 2 : 1))
  return Buffer.from(bytes).toString(wide ? 'utf16le' : 'latin1')
}

function compactFrame(frame: SheetFrame): SheetFrame {
  const next: SheetFrame = {}
  if (frame.styles && Object.keys(frame.styles).length) next.styles = frame.styles
  if (frame.widths?.some((value) => value > 0)) next.widths = frame.widths
  if (frame.heights?.some((value) => value > 0)) next.heights = frame.heights
  if (frame.merges?.length) next.merges = frame.merges
  return next
}

export function excelWidthToPx(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return 0
  return Math.max(36, Math.round(width * 7 + 5))
}

function paletteColor(palette: string[], index: number): string | undefined {
  const value = palette[index]
  if (!value) return undefined
  return `#${value.toLowerCase()}`
}

function hexByte(value: number): string {
  return value.toString(16).padStart(2, '0').toUpperCase()
}

function u16(data: Uint8Array, offset: number): number {
  return (data[offset] ?? 0) | ((data[offset + 1] ?? 0) << 8)
}

function u32(data: Uint8Array, offset: number): number {
  return u16(data, offset) | (u16(data, offset + 2) << 16)
}
