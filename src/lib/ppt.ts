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
import PptxGenJS from 'pptxgenjs'

export type ShapeModel = {
  text: string
  originalText: string
  paras: number[]
  runStart: number
  x: number
  y: number
  w: number
  h: number
  fontPx: number
  color: string
  fill: string | null
  bold: boolean
  align: 'left' | 'center' | 'right'
  valign: 'top' | 'mid' | 'bottom'
}

export type ImageModel = { x: number; y: number; w: number; h: number; src: string }

export type DrawItem = { kind: 'image'; index: number } | { kind: 'shape'; index: number }

export type SlideModel = {
  path: string
  bg: string
  runs: string[]
  originalRuns: string[]
  shapes: ShapeModel[]
  images: ImageModel[]
  draws: DrawItem[]
}

export type Deck = {
  width: number
  height: number
  slides: SlideModel[]
}

type ImageRef = { embed: string; x: number; y: number; w: number; h: number }
type PxBox = { x: number; y: number; w: number; h: number }
type Rel = { id: string; type: string; target: string }
type TextSpan = {
  name: string
  empty: boolean
  tagStart: number
  tagEnd: number
  innerStart: number
  innerEnd: number
}

const OWNERS = new Set(['sp', 'pic', 'graphicframe', 'cxnsp', 'grpsp'])
const TEXT_SHAPES = new Set(['sp', 'graphicframe', 'cxnsp'])
const THEME_ALIAS: Record<string, string> = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }
const DEFAULT_THEME: Record<string, string> = {
  dk1: '#000000',
  lt1: '#ffffff',
  dk2: '#1f497d',
  lt2: '#eeece1',
  accent1: '#4f81bd',
  accent2: '#c0504d',
  accent3: '#9bbb59',
  accent4: '#8064a2',
  accent5: '#4bacc6',
  accent6: '#f79646',
  hlink: '#0000ff',
  folhlink: '#800080',
}
type Theme = Map<string, string>

export function normalizeSlideText(text: string): string {
  let value = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\u00a0/g, ' ')
  if (value.endsWith('\n')) value = value.slice(0, -1)
  return value
}

export function setShapeText(slide: SlideModel, shapeIndex: number, text: string): SlideModel {
  const shape = slide.shapes[shapeIndex]
  if (!shape) return slide
  const nextText = normalizeSlideText(text)
  if (nextText === shape.text) return slide
  const runs = slide.runs.slice()
  const count = shape.paras.reduce((sum, n) => sum + n, 0)
  if (nextText === shape.originalText) {
    for (let i = 0; i < count; i++) runs[shape.runStart + i] = slide.originalRuns[shape.runStart + i] ?? ''
  } else {
    const lines = nextText.split('\n')
    let cursor = shape.runStart
    for (let p = 0; p < shape.paras.length; p++) {
      const n = shape.paras[p]
      const isLast = p === shape.paras.length - 1
      const line = isLast ? lines.slice(p).join('\n') : (lines[p] ?? '')
      if (n > 0) {
        runs[cursor] = line
        for (let k = 1; k < n; k++) runs[cursor + k] = ''
      }
      cursor += n
    }
  }
  const shapes = slide.shapes.slice()
  shapes[shapeIndex] = { ...shape, text: nextText }
  return { ...slide, runs, shapes }
}

export async function blankPptx(): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = '优雅草 Lito'
  pptx.title = '未命名演示文稿'
  pptx.subject = '优雅草 Lito'
  const slide = pptx.addSlide()
  slide.background = { color: 'FFFFFF' }
  slide.addText('标题', {
    x: 0.7,
    y: 0.55,
    w: 11.8,
    h: 1.1,
    fontSize: 36,
    bold: true,
    color: '1C1915',
    fontFace: 'Microsoft YaHei',
  })
  slide.addText('从这里开始写', {
    x: 0.7,
    y: 2,
    w: 11.8,
    h: 3.6,
    fontSize: 20,
    color: '1C1915',
    fontFace: 'Microsoft YaHei',
  })
  return toArrayBuffer(await pptx.write({ outputType: 'arraybuffer' }))
}

export async function parsePpt(buffer: ArrayBuffer): Promise<Deck> {
  const zip = await JSZip.loadAsync(buffer.slice(0))
  const pres = await mustText(zip, 'ppt/presentation.xml')
  const rels = await mustText(zip, 'ppt/_rels/presentation.xml.rels')
  const entries = slideEntries(pres, rels).filter((entry) => zip.file(entry.path))
  if (!entries.length) throw new Error('这份演示文稿里没有幻灯片。')
  const { width, height } = slideSize(pres)
  const theme = await readTheme(zip)
  const slides: SlideModel[] = []
  for (const entry of entries) slides.push(await parseSlide(zip, entry.path, width, height, theme))
  return { width, height, slides }
}

export async function savePpt(buffer: ArrayBuffer, slides: SlideModel[]): Promise<Blob> {
  const zip = await JSZip.loadAsync(buffer.slice(0))
  for (const slide of slides) {
    const file = zip.file(slide.path)
    if (!file) throw new Error('演示文稿缺少页面，已取消保存。')
    const xml = await file.async('string')
    const next = applyRuns(xml, slide.runs, slide.originalRuns)
    if (next !== xml) zip.file(slide.path, next)
  }
  const out = await generate(zip)
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  })
}

export async function addSlide(
  buffer: ArrayBuffer,
  slides: SlideModel[],
): Promise<{ buffer: ArrayBuffer; deck: Deck }> {
  const zip = await JSZip.loadAsync((await bake(buffer, slides)).slice(0))
  await duplicateLast(zip)
  const next = await generate(zip)
  return { buffer: next, deck: await parsePpt(next) }
}

export async function deleteSlide(
  buffer: ArrayBuffer,
  slides: SlideModel[],
  index: number,
): Promise<{ buffer: ArrayBuffer; deck: Deck }> {
  if (slides.length <= 1) throw new Error('至少保留一页幻灯片。')
  const target = slides[index]
  if (!target) throw new Error('没有找到这一页。')
  const zip = await JSZip.loadAsync((await bake(buffer, slides)).slice(0))
  await removeSlide(zip, target.path)
  const next = await generate(zip)
  return { buffer: next, deck: await parsePpt(next) }
}

export async function addTextBox(
  buffer: ArrayBuffer,
  slides: SlideModel[],
  index: number,
): Promise<{ buffer: ArrayBuffer; deck: Deck }> {
  const target = slides[index]
  if (!target) throw new Error('没有找到这一页。')
  const zip = await JSZip.loadAsync((await bake(buffer, slides)).slice(0))
  if (!zip.file(target.path)) throw new Error('没有找到这一页。')
  const xml = await mustText(zip, target.path)
  const count = (xml.match(/<p:sp\b/g) || []).length
  zip.file(target.path, insertTextBox(xml, '新文本', 1400000 + (count % 6) * 780000))
  const next = await generate(zip)
  return { buffer: next, deck: await parsePpt(next) }
}

async function parseSlide(zip: JSZip, path: string, width: number, height: number, theme: Theme): Promise<SlideModel> {
  const xml = await mustText(zip, path)
  const runs = textsFrom(xml)
  const doc = parseXml(xml)
  const layout = await readLayout(zip, path)
  const built = doc ? tryBuild(doc, runs, width, height, layout.placeholders, theme) : null
  const imageRefs = built ? built.imageRefs : doc ? collectImages(doc) : []
  const degraded = degradedModel(runs, width, height)
  const shapes = built ? built.shapes : degraded.shapes
  const ownImages = await loadImages(zip, path, imageRefs)
  const images = [...layout.images, ...ownImages]
  const shift = (item: DrawItem): DrawItem =>
    item.kind === 'image' ? { kind: 'image', index: item.index + layout.images.length } : item
  const ownDraws = built ? built.draws.map(shift) : [...imageRefs.map((_, index) => shift({ kind: 'image', index })), ...degraded.draws]
  const draws = [...layout.images.map((_, index) => ({ kind: 'image' as const, index })), ...ownDraws]
  return {
    path,
    bg: await resolveBg(zip, path, xml, theme),
    runs,
    originalRuns: runs.slice(),
    shapes,
    images,
    draws,
  }
}

function tryBuild(
  doc: Document,
  runs: string[],
  width: number,
  height: number,
  placeholders: Map<string, PxBox>,
  theme: Theme,
): { shapes: ShapeModel[]; draws: DrawItem[]; imageRefs: ImageRef[] } | null {
  const domTexts = domRunTexts(doc)
  if (domTexts.length !== runs.length || domTexts.some((text, index) => text !== runs[index])) return null
  const shapes: ShapeModel[] = []
  const draws: DrawItem[] = []
  const imageRefs: ImageRef[] = []
  let cursor = 0
  let mismatch = false
  walk(doc.documentElement, (el) => {
    if (mismatch) return
    if (isPicture(el)) {
      const ref = imageRefOf(el)
      if (ref) {
        draws.push({ kind: 'image', index: imageRefs.length })
        imageRefs.push(ref)
      }
      if (ln(el) === 'pic') return
    }
    if (!TEXT_SHAPES.has(ln(el))) return
    const paras = paragraphsOf(el)
    if (!paras.length) return
    const flat = paras.flat()
    if (flat.some((text, index) => text !== runs[cursor + index])) {
      mismatch = true
      return
    }
    draws.push({ kind: 'shape', index: shapes.length })
    shapes.push(makeShape(el, paras, cursor, width, height, shapes.length, placeholders, theme))
    cursor += flat.length
  })
  if (mismatch || cursor !== runs.length) return null
  return { shapes, draws, imageRefs }
}

function degradedModel(runs: string[], width: number, height: number): { shapes: ShapeModel[]; draws: DrawItem[] } {
  if (!runs.length) return { shapes: [], draws: [] }
  const text = combine(runs.map((run) => [run]))
  return {
    shapes: [
      {
        text,
        originalText: text,
        paras: runs.map(() => 1),
        runStart: 0,
        x: 48,
        y: 48,
        w: Math.max(200, width - 96),
        h: Math.max(120, height - 96),
        fontPx: 20,
        color: '#1c1915',
        fill: null,
        bold: false,
        align: 'left',
        valign: 'top',
      },
    ],
    draws: [{ kind: 'shape', index: 0 }],
  }
}

function makeShape(
  el: Element,
  paras: string[][],
  runStart: number,
  width: number,
  height: number,
  stack: number,
  placeholders: Map<string, PxBox>,
  theme: Theme,
): ShapeModel {
  const box = absoluteBox(el)
  const key = phKey(el)
  const inherited = !box.found && key ? placeholders.get(key) : undefined
  let x = inherited?.x ?? 48
  let y = inherited?.y ?? 36 + stack * 64
  let w = inherited?.w ?? Math.max(160, width - 96)
  let h = inherited?.h ?? 56
  if (box.found) {
    x = emuToPx(box.x)
    y = emuToPx(box.y)
    w = emuToPx(box.w)
    h = emuToPx(box.h)
  }
  if (w < 32) w = Math.min(Math.max(width - 32, 120), 640)
  if (h < 24) h = 40
  if (!inherited && (x < -40 || x > width - 8)) x = 48
  if (!inherited && (y < -40 || y > height - 8)) y = 36 + stack * 64
  const text = combine(paras)
  return {
    text,
    originalText: text,
    paras: paras.map((para) => para.length),
    runStart,
    x,
    y,
    w,
    h,
    ...shapeStyle(el, theme),
  }
}

function shapeStyle(shape: Element, theme: Theme): Pick<ShapeModel, 'fontPx' | 'color' | 'fill' | 'bold' | 'align' | 'valign'> {
  const rPr = findOwned(shape, 'rpr')
  const sz = Number(rPr?.getAttribute('sz') || '1800')
  const fontPx = Math.max(12, ((Number.isFinite(sz) ? sz : 1800) / 100) * (96 / 72))
  const pPr = findOwned(shape, 'ppr')
  const algn = pPr?.getAttribute('algn')
  const anchor = findOwned(shape, 'bodypr')?.getAttribute('anchor')
  return {
    fontPx,
    color: (rPr && firstColor(rPr, theme)) || '#1c1915',
    fill: shapeFill(shape, theme),
    bold: rPr?.getAttribute('b') === '1',
    align: algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left',
    valign: anchor === 'ctr' ? 'mid' : anchor === 'b' ? 'bottom' : 'top',
  }
}

function paragraphsOf(shape: Element): string[][] {
  const paras: string[][] = []
  walk(shape, (el) => {
    if (ln(el) !== 'p' || owner(el) !== shape) return
    const texts: string[] = []
    walk(el, (node) => {
      if (ln(node) === 't' && owner(node) === shape) texts.push(node.textContent ?? '')
    })
    if (texts.length) paras.push(texts)
  })
  return paras
}

function collectImages(doc: Document): ImageRef[] {
  const refs: ImageRef[] = []
  walk(doc.documentElement, (el) => {
    if (!isPicture(el)) return
    const ref = imageRefOf(el)
    if (ref) refs.push(ref)
  })
  return refs
}

function isPicture(el: Element): boolean {
  if (ln(el) === 'pic') return true
  return (ln(el) === 'sp' || ln(el) === 'cxnsp') && !!findOwned(el, 'blip')
}

function phKey(el: Element): string | null {
  const ph = findOwned(el, 'ph')
  if (!ph) return null
  return `${ph.getAttribute('type') || 'obj'}|${ph.getAttribute('idx') || '0'}`
}

async function readLayout(zip: JSZip, slidePath: string): Promise<{ placeholders: Map<string, PxBox>; images: ImageModel[] }> {
  const placeholders = new Map<string, PxBox>()
  const rels = parseRels((await optionalText(zip, relsPathFor(slidePath))) ?? '')
  const layout = relBySuffix(rels, '/slideLayout')
  if (!layout) return { placeholders, images: [] }
  const layoutPath = resolvePart(slidePath, layout.target)
  const xml = await optionalText(zip, layoutPath)
  const doc = xml ? parseXml(xml) : null
  if (!doc) return { placeholders, images: [] }
  const refs: ImageRef[] = []
  walk(doc.documentElement, (el) => {
    if (isPicture(el)) {
      const ref = imageRefOf(el)
      if (ref) refs.push(ref)
    }
    if (!TEXT_SHAPES.has(ln(el))) return
    const key = phKey(el)
    if (!key) return
    const box = absoluteBox(el)
    if (!box.found) return
    placeholders.set(key, { x: emuToPx(box.x), y: emuToPx(box.y), w: emuToPx(box.w), h: emuToPx(box.h) })
  })
  return { placeholders, images: await loadImages(zip, layoutPath, refs) }
}

function imageRefOf(pic: Element): ImageRef | null {
  const blip = findOwned(pic, 'blip')
  const embed = blip ? attrAny(blip, 'embed') : null
  const box = absoluteBox(pic)
  if (!embed || !box.found) return null
  return {
    embed,
    x: emuToPx(box.x),
    y: emuToPx(box.y),
    w: Math.max(1, emuToPx(box.w)),
    h: Math.max(1, emuToPx(box.h)),
  }
}

async function loadImages(zip: JSZip, slidePath: string, refs: ImageRef[]): Promise<ImageModel[]> {
  if (!refs.length) return []
  const rels = parseRels((await optionalText(zip, relsPathFor(slidePath))) ?? '')
  const images: ImageModel[] = []
  for (const ref of refs) {
    const rel = rels.get(ref.embed)
    const file = rel ? zip.file(resolvePart(slidePath, rel.target)) : null
    const mime = rel ? mimeOf(rel.target) : null
    let src = ''
    if (file && mime) {
      src = `data:${mime};base64,${await file.async('base64')}`
    }
    images.push({ x: ref.x, y: ref.y, w: ref.w, h: ref.h, src })
  }
  return images
}

async function resolveBg(zip: JSZip, slidePath: string, xml: string, theme: Theme): Promise<string> {
  const own = parseXml(xml)
  const ownBg = own ? await paintBg(zip, slidePath, own, theme) : null
  if (ownBg) return ownBg
  const rels = parseRels((await optionalText(zip, relsPathFor(slidePath))) ?? '')
  const layout = relBySuffix(rels, '/slideLayout')
  if (!layout) return '#ffffff'
  const layoutPath = resolvePart(slidePath, layout.target)
  const layoutBg = await readBg(zip, layoutPath, theme)
  if (layoutBg) return layoutBg
  const master = relBySuffix(parseRels((await optionalText(zip, relsPathFor(layoutPath))) ?? ''), '/slideMaster')
  if (!master) return '#ffffff'
  return (await readBg(zip, resolvePart(layoutPath, master.target), theme)) ?? '#ffffff'
}

async function readBg(zip: JSZip, path: string, theme: Theme): Promise<string | null> {
  const xml = await optionalText(zip, path)
  if (!xml) return null
  const doc = parseXml(xml)
  return doc ? paintBg(zip, path, doc, theme) : null
}

async function paintBg(zip: JSZip, path: string, doc: Document, theme: Theme): Promise<string | null> {
  const color = slideBg(doc, theme)
  const embed = bgEmbed(doc)
  if (!embed) return color
  const rels = parseRels((await optionalText(zip, relsPathFor(path))) ?? '')
  const rel = rels.get(embed)
  const file = rel ? zip.file(resolvePart(path, rel.target)) : null
  const mime = rel ? mimeOf(rel.target) : null
  if (!file || !mime) return color
  const src = `data:${mime};base64,${await file.async('base64')}`
  return `url("${src}") center / cover no-repeat`
}

function bgEmbed(doc: Document): string | null {
  let bg: Element | null = null
  walk(doc.documentElement, (el) => {
    if (!bg && ln(el) === 'bg') bg = el
  })
  if (!bg) return null
  let embed: string | null = null
  walk(bg, (el) => {
    if (!embed && ln(el) === 'blip') embed = attrAny(el, 'embed')
  })
  return embed
}

function slideBg(doc: Document, theme: Theme): string | null {
  let bg: Element | null = null
  walk(doc.documentElement, (el) => {
    if (!bg && ln(el) === 'bg') bg = el
  })
  return bg ? firstColor(bg, theme) : null
}

async function duplicateLast(zip: JSZip) {
  const pres = await mustText(zip, 'ppt/presentation.xml')
  const rels = await mustText(zip, 'ppt/_rels/presentation.xml.rels')
  const entries = slideEntries(pres, rels)
  const last = entries[entries.length - 1]
  if (!last || !zip.file(last.path)) throw new Error('这份演示文稿里没有幻灯片。')
  const xml = await mustText(zip, last.path)
  const oldTexts = textsFrom(xml)
  const nextXml = oldTexts.length
    ? applyRuns(
        xml,
        oldTexts.map((_, index) => (index === 0 ? '新幻灯片' : '')),
        oldTexts,
      )
    : insertTextBox(xml, '新幻灯片', 1600000)
  let n = 1
  while (zip.file(`ppt/slides/slide${n}.xml`)) n++
  const nextPath = `ppt/slides/slide${n}.xml`
  zip.file(nextPath, nextXml)
  const copiedRels = await optionalText(zip, relsPathFor(last.path))
  zip.file(
    relsPathFor(nextPath),
    copiedRels ??
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  )
  const newRid = `rId${maxNumber(rels, /Id="rId(\d+)"/g) + 1}`
  const newId = Math.max(255, maxNumber(pres, /\bid="(\d+)"/g)) + 1
  if (!pres.includes('</p:sldIdLst>') || !rels.includes('</Relationships>')) {
    throw new Error('这份演示文稿结构不完整，没法添加幻灯片。')
  }
  zip.file('ppt/presentation.xml', pres.replace('</p:sldIdLst>', `<p:sldId id="${newId}" r:id="${newRid}"/></p:sldIdLst>`))
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    rels.replace(
      '</Relationships>',
      `<Relationship Id="${newRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/></Relationships>`,
    ),
  )
  const types = await optionalText(zip, '[Content_Types].xml')
  if (types?.includes('</Types>')) {
    zip.file(
      '[Content_Types].xml',
      types.replace(
        '</Types>',
        `<Override PartName="/${nextPath}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`,
      ),
    )
  }
}

async function removeSlide(zip: JSZip, slidePath: string) {
  const pres = await mustText(zip, 'ppt/presentation.xml')
  const rels = await mustText(zip, 'ppt/_rels/presentation.xml.rels')
  let rid = ''
  for (const rel of parseRels(rels).values()) {
    if (rel.type.endsWith('/slide') && resolvePart('ppt/presentation.xml', rel.target) === slidePath) rid = rel.id
  }
  const nextPres = rid ? removeTag(pres, 'p:sldId', 'r:id', rid) : null
  const nextRels = rid ? removeTag(rels, 'Relationship', 'Id', rid) : null
  if (!nextPres || !nextRels) throw new Error('没法删除这一页。')
  zip.file('ppt/presentation.xml', nextPres)
  zip.file('ppt/_rels/presentation.xml.rels', nextRels)
  const types = await optionalText(zip, '[Content_Types].xml')
  if (types) {
    zip.file('[Content_Types].xml', types.replace(new RegExp(`<Override\\b[^>]*PartName="${escapeReg(`/${slidePath}`)}"[^>]*/>\\s*`), ''))
  }
  zip.remove(slidePath)
  const relPath = relsPathFor(slidePath)
  if (zip.file(relPath)) zip.remove(relPath)
}

function insertTextBox(xml: string, text: string, y: number): string {
  if (!xml.includes('</p:spTree>')) throw new Error('这一页的结构无法添加文本框。')
  const ids = [...xml.matchAll(/\bid="(\d+)"/g)].map((match) => Number(match[1]))
  const id = Math.max(2, ...ids, 1) + 1
  const box = `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="文本框 ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="640080" y="${y}"/><a:ext cx="7315200" cy="900000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:r><a:rPr lang="zh-CN" sz="2000" dirty="0"><a:solidFill><a:srgbClr val="1C1915"/></a:solidFill><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>${escapeXml(text)}</a:t></a:r></a:p></p:txBody></p:sp>`
  return xml.replace('</p:spTree>', `${box}</p:spTree>`)
}

function applyRuns(xml: string, runs: string[], original: string[]): string {
  const nodes = scanTextNodes(xml)
  if (nodes.length !== runs.length || nodes.length !== original.length) {
    throw new Error('这份演示文稿的文字结构和打开时不一致，为避免损坏文件，已取消保存。')
  }
  if (runs.every((run, index) => run === original[index])) return xml
  let out = ''
  let cursor = 0
  const newlineIndexes = new Set<number>()
  nodes.forEach((node, index) => {
    const value = runs[index] ?? ''
    if (value !== original[index] && value.includes('\n')) newlineIndexes.add(index)
    if (node.empty) {
      out += xml.slice(cursor, node.tagStart)
      if (!value) out += xml.slice(node.tagStart, node.tagEnd)
      else {
        const open = `${xml.slice(node.tagStart, node.tagEnd - 2).replace(/\s*$/, '')}>`
        out += `${open}${escapeXml(value)}</${node.name}>`
      }
      cursor = node.tagEnd
      return
    }
    out += xml.slice(cursor, node.innerStart)
    out += escapeXml(value)
    cursor = node.innerEnd
  })
  out += xml.slice(cursor)
  return newlineIndexes.size ? expandNewlines(out, newlineIndexes) : out
}

function expandNewlines(xml: string, indexes: Set<number>): string {
  let out = xml
  for (const index of [...indexes].sort((a, b) => b - a)) {
    const nodes = scanTextNodes(out)
    const node = nodes[index]
    if (!node || node.empty) continue
    const text = decodeXml(out.slice(node.innerStart, node.innerEnd))
    if (!text.includes('\n')) continue
    const [first, ...rest] = text.split('\n')
    out = out.slice(0, node.innerStart) + escapeXml(first) + out.slice(node.innerEnd)
    const refreshed = scanTextNodes(out)[index]
    if (!refreshed) continue
    const match = /<\/(?:[A-Za-z0-9]+:)?p>/.exec(out.slice(refreshed.innerEnd))
    if (!match) continue
    const at = refreshed.innerEnd + match.index + match[0].length
    const extra = rest
      .map(
        (line) =>
          `<a:p><a:r><a:rPr lang="zh-CN" sz="1800"/><a:t>${escapeXml(line)}</a:t></a:r></a:p>`,
      )
      .join('')
    out = out.slice(0, at) + extra + out.slice(at)
  }
  return out
}

function textsFrom(xml: string): string[] {
  return scanTextNodes(xml).map((node) => (node.empty ? '' : decodeXml(xml.slice(node.innerStart, node.innerEnd))))
}

function scanTextNodes(xml: string): TextSpan[] {
  const ranges = fallbackRanges(xml)
  const out: TextSpan[] = []
  let i = 0
  while (i < xml.length) {
    const lt = xml.indexOf('<', i)
    if (lt < 0) break
    if (xml.startsWith('<!--', lt)) {
      const end = xml.indexOf('-->', lt + 4)
      i = end < 0 ? xml.length : end + 3
      continue
    }
    if (xml[lt + 1] === '/' || xml[lt + 1] === '?' || xml[lt + 1] === '!') {
      i = lt + 1
      continue
    }
    let j = lt + 1
    while (j < xml.length && /[A-Za-z0-9_:]/.test(xml[j] || '')) j++
    const name = xml.slice(lt + 1, j)
    const local = name.includes(':') ? name.slice(name.indexOf(':') + 1) : name
    if (local !== 't') {
      i = lt + 1
      continue
    }
    const gt = xml.indexOf('>', j)
    if (gt < 0) break
    const inside = ranges.some(([start, end]) => lt >= start && lt < end)
    const selfClose = xml[gt - 1] === '/'
    if (selfClose) {
      if (!inside) out.push({ name, empty: true, tagStart: lt, tagEnd: gt + 1, innerStart: gt + 1, innerEnd: gt + 1 })
      i = gt + 1
      continue
    }
    const endTag = `</${name}>`
    const end = xml.indexOf(endTag, gt + 1)
    if (end < 0) {
      i = gt + 1
      continue
    }
    if (!inside) {
      out.push({ name, empty: false, tagStart: lt, tagEnd: end + endTag.length, innerStart: gt + 1, innerEnd: end })
    }
    i = end + endTag.length
  }
  return out
}

function fallbackRanges(xml: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = []
  const re = /<([A-Za-z0-9]+):Fallback\b/g
  let match: RegExpExecArray | null
  while ((match = re.exec(xml))) {
    const endTag = `</${match[1]}:Fallback>`
    const end = xml.indexOf(endTag, match.index)
    if (end < 0) continue
    ranges.push([match.index, end + endTag.length])
    re.lastIndex = end + endTag.length
  }
  return ranges
}

function slideEntries(pres: string, relsXml: string): Array<{ path: string; rid: string }> {
  const rels = parseRels(relsXml)
  const tags = pres.match(/<p:sldId\b[^>]*\/>/g) ?? []
  const ordered = tags.map((tag) => attr(tag, 'r:id')).filter((id): id is string => !!id)
  const ids = ordered.length
    ? ordered
    : [...rels.values()].filter((rel) => rel.type.endsWith('/slide')).map((rel) => rel.id)
  const entries: Array<{ path: string; rid: string }> = []
  for (const rid of ids) {
    const rel = rels.get(rid)
    if (!rel || !rel.type.endsWith('/slide')) continue
    entries.push({ rid, path: resolvePart('ppt/presentation.xml', rel.target) })
  }
  return entries
}

function slideSize(pres: string): { width: number; height: number } {
  const tag = /<p:sldSz\b([^>]*)\/?>/.exec(pres)
  const cx = tag ? Number(attr(tag[1], 'cx')) : 12192000
  const cy = tag ? Number(attr(tag[1], 'cy')) : 6858000
  return {
    width: Number.isFinite(cx) && cx > 0 ? emuToPx(cx) : 960,
    height: Number.isFinite(cy) && cy > 0 ? emuToPx(cy) : 540,
  }
}

function parseRels(xml: string): Map<string, Rel> {
  const map = new Map<string, Rel>()
  for (const tag of xml.match(/<Relationship\b[^>]*\/>/g) ?? []) {
    const id = attr(tag, 'Id')
    const type = attr(tag, 'Type')
    const target = attr(tag, 'Target')
    if (id && type && target) map.set(id, { id, type, target })
  }
  return map
}

function relBySuffix(rels: Map<string, Rel>, suffix: string): Rel | undefined {
  for (const rel of rels.values()) if (rel.type.endsWith(suffix)) return rel
  return undefined
}

export function resolvePart(fromPart: string, target: string): string {
  if (target.startsWith('/')) return target.replace(/^\/+/, '')
  const base = fromPart.split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '..') base.pop()
    else if (part && part !== '.') base.push(part)
  }
  return base.join('/')
}

function relsPathFor(part: string): string {
  const index = part.lastIndexOf('/')
  return `${part.slice(0, index)}/_rels/${part.slice(index + 1)}.rels`
}

function attr(source: string, name: string): string | null {
  const match = new RegExp(`(?:^|[\\s])${escapeReg(name)}="([^"]*)"`).exec(source)
  return match ? decodeXml(match[1]) : null
}

function removeTag(xml: string, tag: string, attribute: string, value: string): string | null {
  const pattern = new RegExp(`<${escapeReg(tag)}\\b[^>]*${escapeReg(attribute)}="${escapeReg(value)}"[^>]*/>\\s*`)
  if (!pattern.test(xml)) return null
  return xml.replace(pattern, '')
}

function maxNumber(xml: string, re: RegExp): number {
  const copy = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)
  let max = 0
  let match: RegExpExecArray | null
  while ((match = copy.exec(xml))) max = Math.max(max, Number(match[1]) || 0)
  return max
}

function absoluteBox(el: Element): { x: number; y: number; w: number; h: number; found: boolean } {
  const xfrm = ownXfrm(el)
  let x = 0
  let y = 0
  let w = 0
  let h = 0
  const found = !!xfrm
  if (xfrm) {
    x = num(firstChild(xfrm, 'off'), 'x')
    y = num(firstChild(xfrm, 'off'), 'y')
    w = num(firstChild(xfrm, 'ext'), 'cx')
    h = num(firstChild(xfrm, 'ext'), 'cy')
  }
  let parent = parentEl(el)
  while (parent) {
    if (ln(parent) === 'grpsp') {
      const group = ownXfrm(parent)
      if (group) {
        const sx = num(firstChild(group, 'chext'), 'cx') || 1
        const sy = num(firstChild(group, 'chext'), 'cy') || 1
        const scaleX = num(firstChild(group, 'ext'), 'cx') / sx || 1
        const scaleY = num(firstChild(group, 'ext'), 'cy') / sy || 1
        x = num(firstChild(group, 'off'), 'x') + (x - num(firstChild(group, 'choff'), 'x')) * scaleX
        y = num(firstChild(group, 'off'), 'y') + (y - num(firstChild(group, 'choff'), 'y')) * scaleY
        w *= scaleX
        h *= scaleY
      }
    }
    parent = parentEl(parent)
  }
  return { x, y, w, h, found }
}

function ownXfrm(shape: Element): Element | null {
  return findOwned(shape, 'xfrm')
}

function shapeFill(shape: Element, theme: Theme): string | null {
  const spPr = findOwned(shape, 'sppr')
  if (!spPr) return null
  for (const child of elements(spPr)) {
    if (ln(child) === 'nofill') return null
    if (ln(child) === 'solidfill') return firstColor(child, theme)
  }
  return null
}

function findOwned(shape: Element, name: string): Element | null {
  let found: Element | null = null
  walk(shape, (el) => {
    if (!found && ln(el) === name && owner(el) === shape) found = el
  })
  return found
}

function firstColor(el: Element, theme: Theme): string | null {
  let color: string | null = null
  walk(el, (node) => {
    if (color) return
    if (ln(node) === 'srgbclr') {
      const value = node.getAttribute('val') || ''
      if (/^[0-9a-fA-F]{6}$/.test(value)) color = `#${value.toLowerCase()}`
      return
    }
    if (ln(node) !== 'schemeclr') return
    const name = (node.getAttribute('val') || '').toLowerCase()
    color = theme.get(THEME_ALIAS[name] || name) || theme.get(name) || null
  })
  return color
}

async function readTheme(zip: JSZip): Promise<Theme> {
  const theme = new Map<string, string>(Object.entries(DEFAULT_THEME))
  const xml = await optionalText(zip, 'ppt/theme/theme1.xml')
  const scheme = xml ? /<a:clrScheme\b[^>]*>([\s\S]*?)<\/a:clrScheme>/.exec(xml)?.[1] : ''
  if (!scheme) return theme
  for (const match of scheme.matchAll(/<a:([A-Za-z0-9]+)>([\s\S]*?)<\/a:\1>/g)) {
    const color = /(?:srgbClr|sysClr)\b[^>]*(?:val|lastClr)="([0-9A-Fa-f]{6})"/.exec(match[2])
    if (color) theme.set(match[1].toLowerCase(), `#${color[1].toLowerCase()}`)
  }
  return theme
}

function owner(el: Element): Element | null {
  let current = parentEl(el)
  while (current) {
    if (OWNERS.has(ln(current))) return current
    current = parentEl(current)
  }
  return null
}

function firstChild(el: Element | null, name: string): Element | null {
  if (!el) return null
  for (const child of elements(el)) if (ln(child) === name) return child
  return null
}

function num(el: Element | null, name: string): number {
  const value = Number(el?.getAttribute(name) || 0)
  return Number.isFinite(value) ? value : 0
}

function emuToPx(emu: number): number {
  return (emu * 96) / 914400
}

function combine(paras: string[][]): string {
  const lines = paras.map((runs) => runs.join(''))
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n')
}

function domRunTexts(doc: Document): string[] {
  const out: string[] = []
  walk(doc.documentElement, (el) => {
    if (ln(el) === 't') out.push(el.textContent ?? '')
  })
  return out
}

function parseXml(xml: string): Document | null {
  try {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (!doc.documentElement || ln(doc.documentElement) === 'parsererror') return null
    return doc
  } catch {
    return null
  }
}

function walk(el: Element, visit: (el: Element) => void) {
  if (ln(el) === 'fallback') return
  visit(el)
  for (const child of elements(el)) walk(child, visit)
}

function elements(node: Node): Element[] {
  const out: Element[] = []
  for (let i = 0; i < node.childNodes.length; i++) {
    const child = node.childNodes.item(i)
    if (child?.nodeType === 1) out.push(child as Element)
  }
  return out
}

function parentEl(node: Node | null): Element | null {
  let current = node?.parentNode ?? null
  while (current && current.nodeType !== 1) current = current.parentNode
  return current?.nodeType === 1 ? (current as Element) : null
}

function ln(el: Element): string {
  const raw = el.localName || el.tagName || ''
  const index = raw.indexOf(':')
  return (index >= 0 ? raw.slice(index + 1) : raw).toLowerCase()
}

function attrAny(el: Element, local: string): string | null {
  const direct = el.getAttribute(local) || el.getAttribute(`r:${local}`)
  if (direct) return direct
  for (let i = 0; i < el.attributes.length; i++) {
    const item = el.attributes.item(i)
    if (!item) continue
    const name = item.name.includes(':') ? item.name.slice(item.name.indexOf(':') + 1) : item.name
    if (name === local) return item.value
  }
  return null
}

function mimeOf(path: string): string | null {
  const ext = path.split('.').pop()?.toLowerCase()
  if (ext === 'png') return 'image/png'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'gif') return 'image/gif'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'bmp') return 'image/bmp'
  return null
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => fromCode(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => fromCode(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function fromCode(value: number): string {
  if (!Number.isFinite(value) || value < 0 || value > 0x10ffff) return ''
  try {
    return String.fromCodePoint(value)
  } catch {
    return ''
  }
}

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function bake(buffer: ArrayBuffer, slides: SlideModel[]): Promise<ArrayBuffer> {
  const blob = await savePpt(buffer, slides)
  return blob.arrayBuffer()
}

async function generate(zip: JSZip): Promise<ArrayBuffer> {
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}

async function mustText(zip: JSZip, path: string): Promise<string> {
  const file = zip.file(path)
  if (!file) throw new Error('这个文件不是能识别的 .pptx。')
  return file.async('string')
}

async function optionalText(zip: JSZip, path: string): Promise<string | null> {
  const file = zip.file(path)
  return file ? file.async('string') : null
}

async function toArrayBuffer(data: unknown): Promise<ArrayBuffer> {
  if (data instanceof ArrayBuffer) return data
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) return data.arrayBuffer()
  throw new Error('无法生成演示文稿')
}
