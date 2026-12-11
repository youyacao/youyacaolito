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
import { SHEET_MAX_COL, SHEET_MAX_ROW, type CellLooks, type SheetTab } from './grid'

const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export async function stampLooks(buffer: ArrayBuffer, sheets: SheetTab[]): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(buffer)
  const stylesXml = await zip.file('xl/styles.xml')?.async('string')
  if (!stylesXml) return buffer
  const slots: { fontId: number; fillId: number }[] = []
  const fonts: string[] = []
  const fills: string[] = []
  const fontAt = new Map<string, number>()
  const fillAt = new Map<string, number>()
  const perSheet: Array<Map<string, number>> = []
  sheets.forEach((sheet) => {
    const map = new Map<string, number>()
    for (const [key, look] of Object.entries(sheet.styles ?? {})) {
      const [r, c] = key.split(':').map(Number)
      if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0) continue
      const color = cleanHex(look.color)
      const fill = cleanHex(look.fill)
      if (!color && !fill) continue
      let fontId = 0
      let fillId = 0
      if (color) {
        fontId = fontAt.get(color) ?? fonts.length + 1
        if (!fontAt.has(color)) {
          fontAt.set(color, fontId)
          fonts.push(`<font><sz val="12"/><color rgb="FF${color}"/><name val="Calibri"/><family val="2"/></font>`)
        }
      }
      if (fill) {
        fillId = fillAt.get(fill) ?? fills.length + 2
        if (!fillAt.has(fill)) {
          fillAt.set(fill, fillId)
          fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/></patternFill></fill>`)
        }
      }
      const signature = `${fontId}:${fillId}`
      let index = slots.findIndex((slot) => `${slot.fontId}:${slot.fillId}` === signature)
      if (index < 0) {
        slots.push({ fontId, fillId })
        index = slots.length - 1
      }
      map.set(encodeCell(r, c), index + 1)
    }
    perSheet.push(map)
  })
  if (!slots.length) return buffer
  const xfs = slots.map(
    (slot) =>
      `<xf numFmtId="0" fontId="${slot.fontId}" fillId="${slot.fillId}" borderId="0" xfId="0" applyFont="${slot.fontId ? 1 : 0}" applyFill="${slot.fillId ? 1 : 0}"/>`,
  )
  zip.file('xl/styles.xml', expandBlock(expandBlock(expandBlock(stylesXml, 'fonts', fonts), 'fills', fills), 'cellXfs', xfs))
  const paths = await sheetPaths(zip)
  for (let i = 0; i < perSheet.length; i++) {
    const path = paths[i]
    const marks = perSheet[i]
    const file = path ? zip.file(path) : null
    if (!file || !marks.size) continue
    zip.file(path, paintSheet(await file.async('string'), marks))
  }
  return zip.generateAsync({ type: 'arraybuffer' })
}

export async function readLooks(buffer: ArrayBuffer): Promise<Array<CellLooks | undefined>> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(buffer)
  } catch {
    return []
  }
  const stylesXml = await zip.file('xl/styles.xml')?.async('string')
  if (!stylesXml) return []
  const fonts = blocks(stylesXml, 'font').map(rgbOf)
  const fills = blocks(stylesXml, 'fill').map((block) => (block.includes('patternType="solid"') ? rgbOf(block) : undefined))
  const xfBlock = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? ''
  const xfs = [...xfBlock.matchAll(/<xf\b([^>]*)\/?>/g)].map((match) => ({
    fontId: Number(attr(match[1], 'fontId') || 0),
    fillId: Number(attr(match[1], 'fillId') || 0),
  }))
  const paths = await sheetPaths(zip)
  const looks: Array<CellLooks | undefined> = []
  for (const path of paths) {
    const xml = await zip.file(path)?.async('string')
    const styles: CellLooks = {}
    if (xml) {
      for (const match of xml.matchAll(/<c\b([^>]*)>/g)) {
        const index = Number(attr(match[1], 's') || '')
        const addr = attr(match[1], 'r')
        const pos = addr ? decodeCell(addr) : null
        const xf = xfs[index]
        if (!pos || !xf || pos.r > SHEET_MAX_ROW || pos.c > SHEET_MAX_COL) continue
        const color = fonts[xf.fontId]
        const fill = fills[xf.fillId]
        if (!color && !fill) continue
        styles[`${pos.r}:${pos.c}`] = { ...(fill ? { fill } : {}), ...(color ? { color } : {}) }
      }
    }
    looks.push(Object.keys(styles).length ? styles : undefined)
  }
  return looks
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
