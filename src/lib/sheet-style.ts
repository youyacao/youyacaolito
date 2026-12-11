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

import JSZip from 'jszip'
import { SHEET_MAX_COL, SHEET_MAX_ROW, lookVisible, type CellEdge, type CellLook, type CellLooks, type CellMerge, type SheetTab } from './grid'
import { excelWidthToPx, type SheetFrame } from './xls-style'

const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

type Slot = { fontId: number; fillId: number; borderId: number; align?: CellLook['align']; wrap?: boolean }

export async function stampLooks(buffer: ArrayBuffer, sheets: SheetTab[]): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(buffer)
  const stylesXml = await zip.file('xl/styles.xml')?.async('string')
  if (!stylesXml) return buffer
  const slots: Slot[] = []
  const fonts: string[] = []
  const fills: string[] = []
  const borders: string[] = []
  const fontAt = new Map<string, number>()
  const fillAt = new Map<string, number>()
  const borderAt = new Map<string, number>()
  const fontBase = blockCount(stylesXml, 'fonts') || 1
  const fillBase = blockCount(stylesXml, 'fills') || 2
  const borderBase = blockCount(stylesXml, 'borders') || 1
  const perSheet: Array<Map<string, number>> = []
  sheets.forEach((sheet) => {
    const map = new Map<string, number>()
    for (const [key, look] of Object.entries(sheet.styles ?? {})) {
      const [r, c] = key.split(':').map(Number)
      if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || !lookVisible(look)) continue
      const color = cleanHex(look.color)
      const fill = cleanHex(look.fill)
      const fontKey = `${color || ''}:${look.bold ? 1 : 0}:${look.sz || ''}:${look.face || ''}`
      let fontId = 0
      if (color || look.bold || look.sz || look.face) {
        fontId = fontAt.get(fontKey) ?? fontBase + fonts.length
        if (!fontAt.has(fontKey)) {
          fontAt.set(fontKey, fontId)
          fonts.push(fontXml(look, color))
        }
      }
      let fillId = 0
      if (fill) {
        fillId = fillAt.get(fill) ?? fillBase + fills.length
        if (!fillAt.has(fill)) {
          fillAt.set(fill, fillId)
          fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/></patternFill></fill>`)
        }
      }
      const borderKey = `${look.left || ''}:${look.right || ''}:${look.top || ''}:${look.bottom || ''}`
      let borderId = 0
      if (borderKey !== ':::') {
        borderId = borderAt.get(borderKey) ?? borderBase + borders.length
        if (!borderAt.has(borderKey)) {
          borderAt.set(borderKey, borderId)
          borders.push(borderXml(look))
        }
      }
      const signature = `${fontId}:${fillId}:${borderId}:${look.align || ''}:${look.wrap ? 1 : 0}`
      let index = slots.findIndex((slot) => `${slot.fontId}:${slot.fillId}:${slot.borderId}:${slot.align || ''}:${slot.wrap ? 1 : 0}` === signature)
      if (index < 0) {
        slots.push({ fontId, fillId, borderId, align: look.align, wrap: look.wrap })
        index = slots.length - 1
      }
      map.set(encodeCell(r, c), blockCount(stylesXml, 'cellXfs') + index)
    }
    perSheet.push(map)
  })
  let styles = stylesXml
  if (slots.length) {
    const xfs = slots.map((slot) => xfXml(slot))
    styles = expandBlock(expandBlock(expandBlock(expandBlock(styles, 'fonts', fonts), 'fills', fills), 'borders', borders), 'cellXfs', xfs)
    zip.file('xl/styles.xml', styles)
  }
  const paths = await sheetPaths(zip)
  for (let i = 0; i < sheets.length; i++) {
    const path = paths[i]
    const file = path ? zip.file(path) : null
    if (!file) continue
    const marks = perSheet[i] ?? new Map<string, number>()
    let xml = marks.size ? paintSheet(await file.async('string'), marks) : await file.async('string')
    xml = paintLayout(xml, sheets[i])
    if (xml) zip.file(path, xml)
  }
  return zip.generateAsync({ type: 'arraybuffer' })
}

export async function readLooks(buffer: ArrayBuffer): Promise<SheetFrame[]> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(buffer)
  } catch {
    return []
  }
  const stylesXml = await zip.file('xl/styles.xml')?.async('string')
  if (!stylesXml) return []
  const theme = await themeColors(zip)
  const fonts = blocks(stylesXml, 'font').map((block) => readFontXml(block, theme))
  const fills = blocks(stylesXml, 'fill').map((block) => (block.includes('patternType="solid"') ? colorOf(block, theme) : undefined))
  const borderBlocks = blocks(stylesXml, 'border')
  const xfBlock = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? ''
  const xfs = [...xfBlock.matchAll(/<xf\b([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g)].map((match) =>
    lookFromXf(match[1], match[2] || '', fonts, fills, borderBlocks),
  )
  const paths = await sheetPaths(zip)
  const frames: SheetFrame[] = []
  for (const path of paths) {
    const xml = await zip.file(path)?.async('string')
    frames.push(xml ? frameFromSheet(xml, xfs) : {})
  }
  return frames
}

function frameFromSheet(xml: string, xfs: CellLook[]): SheetFrame {
  const styles: CellLooks = {}
  const widths: number[] = []
  const heights: number[] = []
  const merges: CellMerge[] = []
  for (const match of xml.matchAll(/<col\b([^>]*)\/?>/g)) {
    const min = Number(attr(match[1], 'min') || 0)
    const max = Number(attr(match[1], 'max') || 0)
    const width = Number(attr(match[1], 'width') || 0)
    if (!min || !max || max - min > 20) continue
    const px = excelWidthToPx(width)
    const end = Math.min(max, SHEET_MAX_COL + 1)
    for (let col = min; col <= end; col++) widths[col - 1] = px
  }
  for (const match of xml.matchAll(/<row\b([^>]*)>/g)) {
    const row = Number(attr(match[1], 'r') || 0) - 1
    if (row < 0 || row > SHEET_MAX_ROW || attr(match[1], 'customHeight') !== '1') continue
    const points = Number(attr(match[1], 'ht') || 0)
    if (points > 0 && points < 400) heights[row] = Math.round((points * 96) / 72)
  }
  for (const match of xml.matchAll(/<mergeCell\b([^>]*)\/?>/g)) {
    const ref = attr(match[1], 'ref') || ''
    const [start, end] = ref.split(':')
    const from = start ? decodeCell(start) : null
    const to = end ? decodeCell(end) : from
    if (!from || !to) continue
    merges.push({
      r: Math.min(from.r, to.r),
      c: Math.min(from.c, to.c),
      rs: Math.abs(to.r - from.r) + 1,
      cs: Math.abs(to.c - from.c) + 1,
    })
  }
  for (const match of xml.matchAll(/<c\b([^>]*)>/g)) {
    const index = Number(attr(match[1], 's') || '')
    const addr = attr(match[1], 'r')
    const pos = addr ? decodeCell(addr) : null
    const look = xfs[index]
    if (!pos || !lookVisible(look) || pos.r > SHEET_MAX_ROW || pos.c > SHEET_MAX_COL) continue
    styles[`${pos.r}:${pos.c}`] = look
  }
  const frame: SheetFrame = {}
  if (Object.keys(styles).length) frame.styles = styles
  if (widths.some((value) => value > 0)) frame.widths = widths
  if (heights.some((value) => value > 0)) frame.heights = heights
  if (merges.length) frame.merges = merges
  return frame
}

function lookFromXf(attrs: string, inner: string, fonts: Array<FontXml | undefined>, fills: Array<string | undefined>, borders: string[]): CellLook {
  const font = fonts[Number(attr(attrs, 'fontId') || 0)]
  const fill = fills[Number(attr(attrs, 'fillId') || 0)]
  const border = borders[Number(attr(attrs, 'borderId') || 0)] || ''
  const horizontal = attr(inner, 'horizontal')
  const look: CellLook = {}
  if (fill) look.fill = fill
  if (font?.color) look.color = font.color
  if (font?.bold) look.bold = true
  if (font?.sz && font.sz !== 11) look.sz = font.sz
  if (font?.face && font.face !== 'Calibri') look.face = font.face
  if (horizontal === 'center') look.align = 'center'
  else if (horizontal === 'right') look.align = 'right'
  else if (horizontal === 'left') look.align = 'left'
  if (/wrapText="1"/.test(inner)) look.wrap = true
  if (border) {
    look.left = edgeOf(border, 'left')
    look.right = edgeOf(border, 'right')
    look.top = edgeOf(border, 'top')
    look.bottom = edgeOf(border, 'bottom')
  }
  return look
}

type FontXml = { bold?: boolean; sz?: number; color?: string; face?: string }

function readFontXml(block: string, theme: Map<string, string>): FontXml {
  const sz = Number(attr(block.match(/<sz\b[^>]*>/)?.[0] || '', 'val') || 0)
  const name = attr(block.match(/<name\b[^>]*>/)?.[0] || '', 'val')
  const bold = /<b\b[^>]*\/?>/.test(block) && !/<b\b[^>]*val="(?:0|false)"/.test(block)
  return {
    ...(bold ? { bold: true } : {}),
    ...(sz ? { sz } : {}),
    ...(name ? { face: name } : {}),
    ...(colorOf(block, theme) ? { color: colorOf(block, theme) } : {})
  }
}

function edgeOf(block: string, side: 'left' | 'right' | 'top' | 'bottom'): CellEdge | undefined {
  const tag = new RegExp(`<${side}\\b([^>]*)\\/?>`).exec(block)
  const style = tag ? attr(tag[1], 'style') : ''
  if (!style || style === 'none') return undefined
  if (style === 'double') return 'double'
  if (style === 'medium' || style.startsWith('medium')) return 'medium'
  if (style === 'thick') return 'thick'
  return 'thin'
}

async function themeColors(zip: JSZip): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const xml = await zip.file('xl/theme/theme1.xml')?.async('string')
  const scheme = xml ? /<a:clrScheme\b[^>]*>([\s\S]*?)<\/a:clrScheme>/.exec(xml)?.[1] : ''
  if (!scheme) return map
  const names = [...scheme.matchAll(/<a:([A-Za-z0-9]+)>[\s\S]*?<\/a:\1>/g)]
  names.forEach((match, index) => {
    const color = /(?:srgbClr|sysClr)\b[^>]*(?:val|lastClr)="([0-9A-Fa-f]{6})"/.exec(match[0])
    if (color) map.set(String(index), `#${color[1].toLowerCase()}`)
  })
  return map
}

function colorOf(chunk: string, theme: Map<string, string>): string | undefined {
  const own = chunk.match(/<(?:color|fgColor)\b[^>]*\/?>/)?.[0] || ''
  const rgb = rgbOf(own)
  if (rgb) return rgb
  const index = attr(own, 'theme')
  return index ? theme.get(index) : undefined
}

function fontXml(look: CellLook, color: string | null): string {
  const face = look.face || 'Calibri'
  return `<font>${look.bold ? '<b/>' : ''}<sz val="${look.sz || 12}"/><color rgb="FF${color || '000000'}"/><name val="${escapeXml(face)}"/><family val="2"/></font>`
}

function borderXml(look: CellLook): string {
  const side = (name: 'left' | 'right' | 'top' | 'bottom', edge: CellEdge | undefined) =>
    edge ? `<${name} style="${edge}"><color rgb="FF000000"/></${name}>` : `<${name}/>`
  return `<border>${side('left', look.left)}${side('right', look.right)}${side('top', look.top)}${side('bottom', look.bottom)}<diagonal/></border>`
}

function xfXml(slot: Slot): string {
  const aligned = Boolean(slot.align || slot.wrap)
  const inner = aligned ? `<alignment${slot.align ? ` horizontal="${slot.align}"` : ''}${slot.wrap ? ' wrapText="1"' : ''}/></xf>` : '/>'
  return `<xf numFmtId="0" fontId="${slot.fontId}" fillId="${slot.fillId}" borderId="${slot.borderId}" xfId="0" applyFont="${slot.fontId ? 1 : 0}" applyFill="${slot.fillId ? 1 : 0}" applyBorder="${slot.borderId ? 1 : 0}" applyAlignment="${aligned ? 1 : 0}"${aligned ? '>' : ''}${inner}`
}

function paintLayout(xml: string, sheet: SheetTab | undefined): string {
  if (!sheet) return xml
  let next = xml
  const cols = (sheet.widths ?? [])
    .map((px, index) => (px > 0 ? `<col min="${index + 1}" max="${index + 1}" width="${((px - 5) / 7).toFixed(2)}" customWidth="1"/>` : ''))
    .filter(Boolean)
  if (cols.length && !next.includes('<cols')) next = next.replace('<sheetData', `<cols>${cols.join('')}</cols><sheetData`)
  sheet.heights?.forEach((px, index) => {
    if (!(px > 0)) return
    const points = ((px * 72) / 96).toFixed(2)
    const row = index + 1
    if (new RegExp(`<row\\b[^>]*\\br="${row}"`).test(next)) {
      next = next.replace(new RegExp(`<row\\b([^>]*\\br="${row}"[^>]*)>`), (_tag, attrs: string) => {
        const withHeight = /\sht="/.test(attrs) ? attrs.replace(/\sht="[^"]*"/, ` ht="${points}"`) : `${attrs} ht="${points}"`
        const flagged = /\scustomHeight="/.test(withHeight) ? withHeight : `${withHeight} customHeight="1"`
        return `<row${flagged}>`
      })
    } else next = insertRowCells(next, row, []).replace(`<row r="${row}">`, `<row r="${row}" ht="${points}" customHeight="1">`)
  })
  if (sheet.merges?.length && !next.includes('<mergeCells')) {
    const cells = sheet.merges
      .map((merge) => `<mergeCell ref="${encodeCell(merge.r, merge.c)}:${encodeCell(merge.r + merge.rs - 1, merge.c + merge.cs - 1)}"/>`)
      .join('')
    next = next.replace('</worksheet>', `<mergeCells count="${sheet.merges.length}">${cells}</mergeCells></worksheet>`)
  }
  return next
}

function blockCount(xml: string, tag: string): number {
  const match = new RegExp(`<${tag}\\b([^>]*)>`).exec(xml)
  return Number(attr(match?.[1] || '', 'count') || 0)
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] || char)
}

async function sheetPaths(zip: JSZip): Promise<string[]> {
  const workbook = await zip.file('xl/workbook.xml')?.async('string')
  const rels = await zip.file('xl/_rels/workbook.xml.rels')?.async('string')
  if (!workbook || !rels) return []
  const targets = new Map<string, string>()
  for (const match of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(match[1], 'Id')
    const target = attr(match[1], 'Target')
    if (id && target) targets.set(id, target.replace(/^\/+/, '').replace(/^xl\//, ''))
  }
  const paths: string[] = []
  for (const match of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const id = attr(match[1], 'r:id')
    const target = id ? targets.get(id) : undefined
    if (target) paths.push(`xl/${target}`)
  }
  return paths
}

function paintSheet(xml: string, marks: Map<string, number>): string {
  const pending = new Map(marks)
  let next = xml.replace(/<c\b([^>]*)>/g, (tag, attrs: string) => {
    const addr = attr(attrs, 'r')
    if (!addr || !pending.has(addr)) return tag
    const index = pending.get(addr) as number
    pending.delete(addr)
    return `<c${withStyle(attrs, index)}>`
  })
  const byRow = new Map<number, string[]>()
  for (const [addr, index] of pending) {
    const pos = decodeCell(addr)
    if (!pos) continue
    const list = byRow.get(pos.r + 1) ?? []
    list.push(`<c r="${addr}" s="${index}"/>`)
    byRow.set(pos.r + 1, list)
  }
  for (const [row, cells] of [...byRow.entries()].sort((a, b) => a[0] - b[0])) {
    next = insertRowCells(next, row, cells)
  }
  let maxR = 0
  let maxC = 0
  for (const addr of marks.keys()) {
    const pos = decodeCell(addr)
    if (!pos) continue
    maxR = Math.max(maxR, pos.r)
    maxC = Math.max(maxC, pos.c)
  }
  return next.replace(/<dimension\b([^>]*)\/?>/, (tag, attrs: string) => {
    const ref = attr(attrs, 'ref') || 'A1'
    const end = decodeCell(ref.split(':').pop() || 'A1')
    const start = ref.includes(':') ? ref.split(':')[0] : 'A1'
    const r = Math.max(end?.r ?? 0, maxR)
    const c = Math.max(end?.c ?? 0, maxC)
    return tag.replace(/ref="[^"]*"/, `ref="${start}:${encodeCell(r, c)}"`)
  })
}

function insertRowCells(xml: string, row: number, cells: string[]): string {
  const found = new RegExp(`<row\\b[^>]*\\br="${row}"[^>]*>[\\s\\S]*?</row>`).exec(xml)
  if (found) return xml.replace(found[0], found[0].replace('</row>', `${cells.join('')}</row>`))
  const snippet = `<row r="${row}">${cells.join('')}</row>`
  const rows = [...xml.matchAll(/<row\b[^>]*\br="(\d+)"/g)]
  const next = rows.find((match) => Number(match[1]) > row)
  if (next?.index != null) return xml.slice(0, next.index) + snippet + xml.slice(next.index)
  return xml.replace('</sheetData>', `${snippet}</sheetData>`)
}

function withStyle(attrs: string, index: number): string {
  if (/\ss="\d+"/.test(attrs)) return attrs.replace(/\ss="\d+"/, ` s="${index}"`)
  return `${attrs} s="${index}"`
}

function expandBlock(xml: string, tag: string, extras: string[]): string {
  if (!extras.length) return xml
  const match = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`).exec(xml)
  if (!match) return xml
  const count = Number(attr(match[1], 'count') || 0) + extras.length
  const open = match[0].slice(0, match[0].indexOf('>') + 1).replace(/count="\d+"/, `count="${count}"`)
  return xml.replace(match[0], `${open}${match[2]}${extras.join('')}</${tag}>`)
}

function blocks(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((match) => match[1])
}

function rgbOf(chunk: string): string | undefined {
  const value = /rgb="([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})"/.exec(chunk)?.[1]
  if (!value) return undefined
  return `#${(value.length === 8 ? value.slice(2) : value).toLowerCase()}`
}

function attr(source: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(source)
  return match ? match[1] : null
}

function encodeCell(r: number, c: number): string {
  let n = c + 1
  let col = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    col = COLS[rem] + col
    n = Math.floor((n - 1) / 26)
  }
  return `${col}${r + 1}`
}

function decodeCell(addr: string): { r: number; c: number } | null {
  const match = /^([A-Z]+)(\d+)$/.exec(addr.toUpperCase())
  if (!match) return null
  let c = 0
  for (const ch of match[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  const r = Number(match[2]) - 1
  if (r < 0 || c <= 0) return null
  return { r, c: c - 1 }
}

function cleanHex(value: string | undefined): string | null {
  const match = /^#?([0-9A-Fa-f]{6})$/.exec(value?.trim() || '')
  return match ? match[1].toUpperCase() : null
}
