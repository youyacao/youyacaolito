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

import { Buffer } from 'buffer'
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  type INumberingOptions,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  type ParagraphChild,
} from 'docx'
import mammoth from 'mammoth'
import { extractDoc } from './doc-ole'

type Marks = { bold?: boolean; italics?: boolean; underline?: boolean }
type Block = Paragraph | Table

const BLOCKS = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'TABLE',
  'DIV',
  'BLOCKQUOTE',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'MAIN',
])

export function sanitizeHtml(html: string): string {
  const holder = document.createElement('div')
  holder.innerHTML = html
  holder.querySelectorAll('script, iframe, object, embed, link, meta, style').forEach((node) => node.remove())
  holder.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on') || name === 'srcdoc') el.removeAttribute(attr.name)
      if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name)
    }
  })
  return holder.innerHTML
}

export async function docxToHtml(buffer: ArrayBuffer): Promise<string> {
  return wordFileToHtml(buffer)
}

export async function wordFileToHtml(buffer: ArrayBuffer): Promise<string> {
  const head = new Uint8Array(buffer.slice(0, 8))
  const ole = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0
  if (ole) return docBinaryToHtml(buffer)
  return docxXmlToHtml(buffer)
}

async function docBinaryToHtml(buffer: ArrayBuffer): Promise<string> {
  try {
    const extracted = await extractDoc(Buffer.from(buffer))
    return plainTextToHtml(extracted.getBody())
  } catch (err) {
    if (err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)) throw err
    throw new Error('这个 Word 文件打不开，可能已损坏或已加密。')
  }
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\u0000/g, '')
  if (!normalized.trim()) return '<p></p>'
  return normalized
    .split('\n')
    .map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`)
    .join('')
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function docxXmlToHtml(buffer: ArrayBuffer): Promise<string> {
  const withImages = {
    ...layoutOptions(),
    convertImage: mammoth.images.imgElement(async (image) => {
      const data = await image.readAsBase64String()
      return { src: `data:${image.contentType};base64,${data}` }
    }),
  }
  let html = ''
  let opened = false
  try {
    html = (await convertDocx(buffer, withImages)).value
    opened = true
  } catch {
    try {
      html = (await convertDocx(buffer, layoutOptions())).value
      opened = true
    } catch {
      opened = false
    }
  }
  const clean = sanitizeHtml(html || '')
  if (opened && visibleText(clean)) return clean
  const raw = await readDocxText(buffer).catch(() => '')
  if (raw.trim()) return plainTextToHtml(raw)
  if (opened) return clean.trim() ? clean : '<p></p>'
  throw new Error('这个 Word 文件打不开，可能已损坏或已加密。')
}

function visibleText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

async function readDocxText(buffer: ArrayBuffer): Promise<string> {
  const result = await convertDocx(buffer, undefined, true)
  return result.value
}

const LAYOUT_HEADINGS: Array<[string, string]> = [
  ['Heading 1', 'h1'],
  ['Heading 2', 'h2'],
  ['Heading 3', 'h3'],
  ['Heading 4', 'h4'],
  ['Heading 5', 'h5'],
  ['Heading 6', 'h6'],
  ['heading 1', 'h1'],
  ['heading 2', 'h2'],
  ['heading 3', 'h3'],
  ['heading 4', 'h4'],
  ['heading 5', 'h5'],
  ['heading 6', 'h6'],
  ['Heading1', 'h1'],
  ['Heading2', 'h2'],
  ['Heading3', 'h3'],
  ['标题 1', 'h1'],
  ['标题 2', 'h2'],
  ['标题 3', 'h3'],
  ['标题 4', 'h4'],
  ['标题1', 'h1'],
  ['标题2', 'h2'],
  ['标题3', 'h3'],
  ['标题4', 'h4'],
  ['标题', 'h1'],
  ['Title', 'h1'],
  ['Subtitle', 'h2'],
  ['副标题', 'h2'],
  ['Quote', 'blockquote'],
  ['Intense Quote', 'blockquote'],
  ['引用', 'blockquote'],
  ['Normal', 'p'],
  ['Body', 'p'],
  ['正文', 'p'],
]

const STYLE_IDS: Record<string, string> = {
  Heading1: 'Heading 1',
  Heading2: 'Heading 2',
  Heading3: 'Heading 3',
  Heading4: 'Heading 4',
  Heading5: 'Heading 5',
  Heading6: 'Heading 6',
  Title: 'Title',
  Subtitle: 'Subtitle',
}

type LayoutNode = {
  type?: string
  styleId?: string | null
  styleName?: string | null
  alignment?: string | null
  numbering?: unknown
  fontSize?: number | null
  indent?: { start?: string | null; firstLine?: string | null }
}

function layoutOptions() {
  return {
    styleMap: layoutStyleMap(),
    transformDocument: layoutDocument,
    ignoreEmptyParagraphs: false,
  }
}

function layoutStyleMap(): string[] {
  const rules: string[] = []
  const aligns = ['center', 'right', 'justify']
  for (const [name, tag] of LAYOUT_HEADINGS) {
    rules.push(`p[style-name='${name}'] => ${tag}:fresh`)
    for (const align of aligns) {
      rules.push(layoutRule(name, tag, align, 0, false))
      rules.push(layoutRule(name, tag, align, 0, true))
      for (let level = 1; level <= 8; level++) {
        rules.push(layoutRule(name, tag, align, level, false))
        rules.push(layoutRule(name, tag, align, level, true))
      }
    }
    rules.push(layoutRule(name, tag, '', 0, true))
    for (let level = 1; level <= 8; level++) {
      rules.push(layoutRule(name, tag, '', level, false))
      rules.push(layoutRule(name, tag, '', level, true))
    }
  }
  for (let half = 16; half <= 144; half++) {
    const pt = half / 2
    rules.push(`r[style-name='Sz${String(pt).replace('.', '_')}'] => span[style='font-size: ${pt}pt']`)
  }
  const highlights: Record<string, string> = {
    yellow: '#fff3a3',
    green: '#b7efc5',
    cyan: '#b8f2ef',
    magenta: '#f6c1e0',
    blue: '#c5dcff',
    red: '#ffc9c9',
    darkYellow: '#ffe08a',
    lightGray: '#ececec',
  }
  for (const [name, color] of Object.entries(highlights)) {
    rules.push(`highlight[color='${name}'] => span[style='background: ${color}']`)
  }
  return rules
}

function layoutRule(name: string, tag: string, align: string, indent: number, first: boolean): string {
  const styleName = decorateName(name, align, indent, first)
  const css = [
    align === 'center' || align === 'right' || align === 'justify' ? `text-align: ${align}` : '',
    indent ? `margin-left: ${indent * 24}px` : '',
    first ? 'text-indent: 2em' : '',
  ]
    .filter(Boolean)
    .join('; ')
  return `p[style-name='${styleName}'] => ${tag}[style='${css}']:fresh`
}

const mammothLayout = mammoth as typeof mammoth & {
  transforms: {
    run: (fn: (run: LayoutNode) => LayoutNode) => (doc: LayoutNode) => LayoutNode
    paragraph: (fn: (paragraph: LayoutNode) => LayoutNode) => (doc: LayoutNode) => LayoutNode
  }
}

function layoutDocument(document: LayoutNode): LayoutNode {
  const withRuns = mammothLayout.transforms.run((run: LayoutNode) => {
    if (!run.fontSize || run.styleName) return run
    const pt = Math.round(run.fontSize * 2) / 2
    return { ...run, styleName: `Sz${String(pt).replace('.', '_')}` }
  })(document)
  return mammothLayout.transforms.paragraph((paragraph: LayoutNode) => {
    if (paragraph.numbering) return paragraph
    const align = alignToken(paragraph.alignment)
    const indent = indentLevel(paragraph.indent?.start)
    const first = Boolean(paragraph.indent?.firstLine && Number(paragraph.indent.firstLine) >= 200)
    if (!align && !indent && !first) return paragraph
    const name = paragraph.styleName || STYLE_IDS[paragraph.styleId || ''] || 'Normal'
    return { ...paragraph, styleName: decorateName(name, align, indent, first) }
  })(withRuns)
}

function decorateName(name: string, align: string, indent: number, first: boolean): string {
  let next = name
  if (align) next += `@@${align}`
  if (indent) next += `@@i${indent}`
  if (first) next += '@@f'
  return next
}

function alignToken(value?: string | null): string {
  if (value === 'center' || value === 'right') return value
  if (value === 'both' || value === 'distribute' || value === 'justify') return 'justify'
  return ''
}

function indentLevel(value?: string | null): number {
  const twips = Number(value)
  if (!Number.isFinite(twips) || twips < 200) return 0
  return Math.min(8, Math.max(1, Math.round(twips / 420)))
}

async function convertDocx(
  buffer: ArrayBuffer,
  options: Parameters<typeof mammoth.convertToHtml>[1],
  raw = false,
) {
  const attempts: Array<{ arrayBuffer?: ArrayBuffer; buffer?: unknown }> = [{ arrayBuffer: buffer }]
  const nodeBuffer = (globalThis as { Buffer?: { from(data: ArrayBuffer): unknown } }).Buffer
  if (nodeBuffer) attempts.push({ buffer: nodeBuffer.from(buffer) })
  const convert = (raw ? mammoth.extractRawText : mammoth.convertToHtml) as (
    input: { arrayBuffer?: ArrayBuffer; buffer?: unknown },
    options?: Parameters<typeof mammoth.convertToHtml>[1],
  ) => Promise<{ value: string }>
  let last: unknown
  for (const input of attempts) {
    try {
      return await convert(input, raw ? undefined : options)
    } catch (err) {
      last = err
    }
  }
  throw last instanceof Error ? last : new Error('无法读取这份 Word 文档')
}

export async function htmlToDocx(html: string, title: string): Promise<Blob> {
  const { blocks, numbering } = htmlToBlocks(sanitizeHtml(html))
  const doc = new Document({
    creator: '优雅草 Lito',
    title: title.replace(/\.docx$/i, ''),
    description: '由优雅草 Lito 编辑',
    styles: {
      default: {
        document: {
          run: { font: 'Microsoft YaHei', size: 24 },
          paragraph: { spacing: { after: 120 } },
        },
      },
      paragraphStyles: [
        {
          id: 'Heading1',
          name: 'Heading 1',
          basedOn: 'Normal',
          next: 'Normal',
          run: { font: 'Microsoft YaHei', size: 36, bold: true, color: '1C1915' },
          paragraph: { spacing: { before: 240, after: 160 } },
        },
        {
          id: 'Heading2',
          name: 'Heading 2',
          basedOn: 'Normal',
          next: 'Normal',
          run: { font: 'Microsoft YaHei', size: 30, bold: true, color: '1C1915' },
          paragraph: { spacing: { before: 200, after: 120 } },
        },
        {
          id: 'Heading3',
          name: 'Heading 3',
          basedOn: 'Normal',
          next: 'Normal',
          run: { font: 'Microsoft YaHei', size: 26, bold: true, color: '1C1915' },
          paragraph: { spacing: { before: 160, after: 80 } },
        },
      ],
    },
    ...(numbering.config.length ? { numbering } : {}),
    sections: [{ children: blocks }],
  })
  return Packer.toBlob(doc)
}

function htmlToBlocks(html: string): {
  blocks: Block[]
  numbering: INumberingOptions
} {
  const root = document.createElement('div')
  root.innerHTML = html
  const ols = [...root.querySelectorAll('ol')]
  const olRefs = new Map<Element, string>()
  ols.forEach((ol, index) => olRefs.set(ol, `ol-${index}`))
  const blocks: Block[] = []
  emitChildren(root, blocks, olRefs)
  if (!blocks.length) blocks.push(new Paragraph({ children: [new TextRun('')] }))
  return {
    blocks,
    numbering: {
      config: ols.map((_, index) => ({
        reference: `ol-${index}`,
        levels: [
          {
            level: 0,
            format: LevelFormat.DECIMAL,
            text: '%1.',
            alignment: AlignmentType.START,
          },
        ],
      })),
    },
  }
}

function emitChildren(parent: Element, out: Block[], olRefs: Map<Element, string>) {
  const pending: ParagraphChild[] = []
  const flush = () => {
    if (!pending.length) return
    out.push(new Paragraph({ spacing: { after: 160 }, children: pending.splice(0) }))
  }
  for (const node of [...parent.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = inlineText(node.textContent ?? '')
      if (text.trim()) pending.push(textRun(text, {}))
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const child = node as HTMLElement
    if (BLOCKS.has(child.tagName)) {
      flush()
      emitBlock(child, out, olRefs)
    } else if (child.tagName === 'BR') {
      flush()
    } else {
      collectInline(child, {}, pending)
    }
  }
  flush()
}

function emitBlock(el: HTMLElement, out: Block[], olRefs: Map<Element, string>) {
  const tag = el.tagName
  if (tag === 'UL') {
    emitList(el, out, false, null, olRefs)
    return
  }
  if (tag === 'OL') {
    emitList(el, out, true, olRefs.get(el) ?? 'ol-0', olRefs)
    return
  }
  if (tag === 'TABLE') {
    const table = emitTable(el, olRefs)
    if (table) out.push(table)
    return
  }
  if (hasBlockChild(el)) {
    emitChildren(el, out, olRefs)
    return
  }
  const children: ParagraphChild[] = []
  collectInline(el, {}, children)
  out.push(paragraphFor(tag, children, alignmentOf(el)))
}

function emitList(
  list: Element,
  out: Block[],
  ordered: boolean,
  ref: string | null,
  olRefs: Map<Element, string>,
) {
  for (const li of [...list.children]) {
    if (li.tagName !== 'LI') continue
    const children: ParagraphChild[] = []
    collectInline(li, {}, children)
    const content = children.length ? children : [new TextRun('')]
    const alignment = alignmentOf(li as HTMLElement)
    if (ordered && ref) {
      out.push(new Paragraph({ numbering: { reference: ref, level: 0 }, alignment, children: content }))
    } else {
      out.push(new Paragraph({ bullet: { level: 0 }, alignment, children: content }))
    }
    for (const child of [...li.children]) {
      if (child.tagName === 'UL') emitList(child, out, false, null, olRefs)
      if (child.tagName === 'OL') emitList(child, out, true, olRefs.get(child) ?? ref, olRefs)
    }
  }
}

function emitTable(table: Element, olRefs: Map<Element, string>): Table | null {
  const rowEls = tableRows(table)
  if (!rowEls.length) return null
  const counts = rowEls.map(
    (row) => [...row.children].filter((cell) => cell.tagName === 'TD' || cell.tagName === 'TH').length,
  )
  const colCount = Math.max(1, ...counts)
  const colWidth = Math.floor(9360 / colCount)
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'E6DFD2' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const rows = rowEls.map((row) => {
    const cells = [...row.children].filter((cell) => cell.tagName === 'TD' || cell.tagName === 'TH')
    return new TableRow({
      children: cells.map((cell) => {
        const blocks: Block[] = []
        emitChildren(cell, blocks, olRefs)
        const paragraphs = blocks.filter((block): block is Paragraph => block instanceof Paragraph)
        if (!paragraphs.length) paragraphs.push(new Paragraph({ children: [new TextRun('')] }))
        const span = Math.max(1, Number(cell.getAttribute('colspan') || 1))
        return new TableCell({
          borders,
          width: { size: colWidth * span, type: WidthType.DXA },
          columnSpan: span,
          children: paragraphs,
        })
      }),
    })
  })
  return new Table({ width: { size: 9360, type: WidthType.DXA }, rows })
}

function tableRows(table: Element): Element[] {
  const rows: Element[] = []
  for (const child of [...table.children]) {
    if (child.tagName === 'TR') rows.push(child)
    if (child.tagName === 'TBODY' || child.tagName === 'THEAD' || child.tagName === 'TFOOT') {
      for (const row of [...child.children]) if (row.tagName === 'TR') rows.push(row)
    }
  }
  return rows
}

function paragraphFor(tag: string, children: ParagraphChild[], alignment?: (typeof AlignmentType)[keyof typeof AlignmentType]): Paragraph {
  const content = children.length ? children : [new TextRun('')]
  if (tag === 'H1') {
    return new Paragraph({ heading: HeadingLevel.HEADING_1, alignment, spacing: { before: 200, after: 160 }, children: content })
  }
  if (tag === 'H2') {
    return new Paragraph({ heading: HeadingLevel.HEADING_2, alignment, spacing: { before: 160, after: 120 }, children: content })
  }
  if (tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
    return new Paragraph({ heading: HeadingLevel.HEADING_3, alignment, spacing: { before: 120, after: 80 }, children: content })
  }
  return new Paragraph({ alignment, spacing: { after: 160 }, children: content })
}

function alignmentOf(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  const raw = `${el.style?.textAlign || ''} ${el.getAttribute?.('align') || ''}`.toLowerCase()
  if (raw.includes('center')) return AlignmentType.CENTER
  if (raw.includes('justify')) return AlignmentType.BOTH
  if (raw.includes('right') || raw.includes('end')) return AlignmentType.RIGHT
  if (raw.includes('left') || raw.includes('start')) return AlignmentType.LEFT
  return undefined
}

function collectInline(el: Element, marks: Marks, out: ParagraphChild[]) {
  for (const node of [...el.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = inlineText(node.textContent ?? '')
      if (text) out.push(textRun(text, marks))
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const child = node as HTMLElement
    const tag = child.tagName
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'UL' || tag === 'OL' || tag === 'TABLE') continue
    if (tag === 'BR') {
      out.push(new TextRun({ break: 1 }))
      continue
    }
    if (tag === 'IMG') {
      const image = imageRun(child)
      if (image) out.push(image)
      continue
    }
    if (tag === 'A') {
      const href = safeLink(child.getAttribute('href') || '')
      const inner: ParagraphChild[] = []
      collectInline(child, mergeMarks(child, marks), inner)
      if (href && inner.length && inner.every((item) => item instanceof TextRun)) {
        out.push(new ExternalHyperlink({ link: href, children: inner }))
      } else {
        out.push(...inner)
      }
      continue
    }
    collectInline(child, mergeMarks(child, marks), out)
  }
}

function hasBlockChild(el: Element): boolean {
  return [...el.children].some((child) => BLOCKS.has(child.tagName))
}

function mergeMarks(el: HTMLElement, marks: Marks): Marks {
  const next = { ...marks }
  const tag = el.tagName
  if (tag === 'B' || tag === 'STRONG') next.bold = true
  if (tag === 'I' || tag === 'EM') next.italics = true
  if (tag === 'U') next.underline = true
  const weight = el.style.fontWeight
  if (weight === 'bold' || Number(weight) >= 600) next.bold = true
  if (el.style.fontStyle === 'italic') next.italics = true
  const decoration = `${el.style.textDecoration} ${el.style.textDecorationLine}`
  if (decoration.includes('underline')) next.underline = true
  return next
}

function textRun(text: string, marks: Marks): TextRun {
  return new TextRun({
    text,
    bold: marks.bold,
    italics: marks.italics,
    underline: marks.underline ? { type: UnderlineType.SINGLE } : undefined,
    font: 'Microsoft YaHei',
    size: 24,
  })
}

function imageRun(img: HTMLElement): ImageRun | null {
  const parsed = dataUriBytes(img.getAttribute('src') || '')
  if (!parsed) return null
  const size = imageSize(img)
  return new ImageRun({
    type: parsed.type,
    data: parsed.data,
    transformation: size,
  })
}

function dataUriBytes(src: string): { type: 'png' | 'jpg' | 'gif' | 'bmp'; data: Uint8Array } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(src.trim())
  if (!match) return null
  const type = imageKind(match[1])
  if (!type) return null
  const binary = atob(match[2].replace(/\s/g, ''))
  const data = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
  return { type, data }
}

function imageKind(mime: string): 'png' | 'jpg' | 'gif' | 'bmp' | null {
  if (mime.includes('png')) return 'png'
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg'
  if (mime.includes('gif')) return 'gif'
  if (mime.includes('bmp')) return 'bmp'
  return null
}

function imageSize(img: Element): { width: number; height: number } {
  let width = Number(img.getAttribute('width') || 0)
  let height = Number(img.getAttribute('height') || 0)
  if (!width || !height) {
    width = 480
    height = 320
  }
  if (width > 560) {
    height = Math.round((height * 560) / width)
    width = 560
  }
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }
}

function safeLink(href: string): string | null {
  const value = href.trim()
  if (/^https?:\/\//i.test(value) || /^mailto:/i.test(value)) return value
  return null
}

function inlineText(text: string): string {
  if (!text || /^[\n\r]+$/.test(text)) return ''
  return text.replace(/\u00a0/g, ' ').replace(/[\t\n\r ]+/g, ' ')
}
