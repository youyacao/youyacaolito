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
      html = (await convertDocx(buffer, undefined)).value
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
  out.push(paragraphFor(tag, children))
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
    if (ordered && ref) {
      out.push(new Paragraph({ numbering: { reference: ref, level: 0 }, children: content }))
    } else {
      out.push(new Paragraph({ bullet: { level: 0 }, children: content }))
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

function paragraphFor(tag: string, children: ParagraphChild[]): Paragraph {
  const content = children.length ? children : [new TextRun('')]
  if (tag === 'H1') {
    return new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 200, after: 160 }, children: content })
  }
  if (tag === 'H2') {
    return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 160, after: 120 }, children: content })
  }
  if (tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
    return new Paragraph({ heading: HeadingLevel.HEADING_3, spacing: { before: 120, after: 80 }, children: content })
  }
  return new Paragraph({ spacing: { after: 160 }, children: content })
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
