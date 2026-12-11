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
import CFB from 'cfb'
import PptxGenJS from 'pptxgenjs'

const RT_SLIDE = 1006
const RT_NOTES = 1010
const RT_SLIDE_PERSIST = 1011
const RT_SLIDE_LIST = 4080
const RT_TEXT_CHARS = 4000
const RT_TEXT_BYTES = 4008

type Picture = { mime: 'image/png' | 'image/jpeg' | 'image/gif'; data: Uint8Array }
type Draft = { texts: string[]; images: Picture[]; from: number; to: number }

export async function pptOleToPptx(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer)
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) return buffer
  const slides = readOleSlides(bytes)
  if (!slides.length) throw new Error('这个旧版 .ppt 里没有能读出的幻灯片。')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = '优雅草 Lito'
  pptx.title = '演示文稿'
  pptx.subject = '由旧版 .ppt 打开'
  for (const item of slides) {
    const slide = pptx.addSlide()
    slide.background = { color: 'FFFFFF' }
    const images = item.images.slice(0, 6)
    images.forEach((image, index) => {
      const alone = images.length === 1 && item.texts.length === 0
      slide.addImage({
        data: `data:${image.mime};base64,${Buffer.from(image.data).toString('base64')}`,
        x: alone ? 0.4 : 0.45 + (index % 3) * 4.3,
        y: alone ? 0.35 : 0.35 + Math.floor(index / 3) * 2.55,
        w: alone ? 12.5 : 4.05,
        h: alone ? 6.8 : 2.35,
      })
    })
    let y = images.length ? (images.length > 3 ? 5.5 : 3.15) : 0.45
    item.texts.slice(0, 10).forEach((text, index) => {
      const title = index === 0
      slide.addText(text, {
        x: 0.55,
        y: Math.min(y, 6.5),
        w: 12.2,
        h: title ? 0.85 : 0.7,
        fontSize: title ? 28 : 18,
        bold: title,
        color: '1C1915',
        fontFace: 'Microsoft YaHei',
      })
      y += title ? 0.95 : 0.75
    })
  }
  const written = await pptx.write({ outputType: 'arraybuffer' })
  if (written instanceof ArrayBuffer) return written
  if (ArrayBuffer.isView(written)) {
    return written.buffer.slice(written.byteOffset, written.byteOffset + written.byteLength) as ArrayBuffer
  }
  throw new Error('这个旧版 .ppt 打不开。')
}

function readOleSlides(bytes: Uint8Array): Draft[] {
  let container
  try {
    container = CFB.read(bytes, { type: 'array' })
  } catch {
    throw new Error('这个演示文稿打不开，可能已损坏。')
  }
  const entry = CFB.find(container, '/PowerPoint Document') || CFB.find(container, 'PowerPoint Document')
  if (!entry?.content) {
    if (CFB.find(container, '/EncryptionInfo')) throw new Error('这个演示文稿有密码，这一版还不能打开。')
    throw new Error('这个文件不是能识别的 .ppt。')
  }
  const stream = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
  const slides = walkSlides(stream)
  const usable = slides.filter((slide) => slide.texts.length || slide.images.length)
  return usable.length ? slides : []
}

function walkSlides(bytes: Uint8Array): Draft[] {
  const slides: Draft[] = []
  const outline: Draft[] = []
  const stack: { type: number; end: number }[] = []
  let current: Draft | null = null
  let listing = false
  let i = 0
  while (i + 8 <= bytes.length) {
    while (stack.length && i >= stack[stack.length - 1].end) {
      const done = stack.pop()
      if (!done) break
      if (done.type === RT_SLIDE && current) {
        current.images = picturesIn(bytes, current.from, current.to)
        slides.push(current)
        current = null
      }
      if (done.type === RT_SLIDE_LIST) listing = false
    }
    const version = readU16(bytes, i) & 0xf
    const type = readU16(bytes, i + 2)
    const len = readU32(bytes, i + 4)
    const start = i + 8
    if (!Number.isFinite(len) || len < 0 || start + len > bytes.length) break
    const end = start + len
    if (version === 0xf) {
      if (len > 0) {
        stack.push({ type, end })
        if (type === RT_SLIDE) current = { texts: [], images: [], from: start, to: end }
        if (type === RT_SLIDE_LIST) listing = true
        i = start
        continue
      }
    } else if (!inside(stack, RT_NOTES)) {
      if (type === RT_SLIDE_PERSIST && listing) outline.push({ texts: [], images: [], from: start, to: end })
      if (type === RT_TEXT_CHARS || type === RT_TEXT_BYTES) {
        const text = cleanText(type === RT_TEXT_CHARS ? decodeUtf16(bytes, start, len) : decodeBytes(bytes, start, len))
        const target = current ?? (listing ? outline[outline.length - 1] : undefined)
        if (text && target && target.texts[target.texts.length - 1] !== text) target.texts.push(text)
      }
    }
    i = end
  }
  if (current) {
    current.images = picturesIn(bytes, current.from, current.to)
    slides.push(current)
  }
  return slides.length ? slides : outline
}

function picturesIn(bytes: Uint8Array, start: number, end: number): Picture[] {
  const found: Picture[] = []
  let i = start
  while (i + 8 < end && found.length < 6) {
    if (bytes[i] === 0x89 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x4e && bytes[i + 3] === 0x47) {
      const stop = indexOf(bytes, [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82], i + 8, end)
      if (stop > i) {
        found.push({ mime: 'image/png', data: bytes.slice(i, stop + 8) })
        i = stop + 8
        continue
      }
    }
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      const stop = indexOf(bytes, [0xff, 0xd9], i + 3, Math.min(end, i + 8_000_000))
      if (stop > i + 200) {
        found.push({ mime: 'image/jpeg', data: bytes.slice(i, stop + 2) })
        i = stop + 2
        continue
      }
    }
    i += 1
  }
  return found
}

function inside(stack: { type: number }[], type: number): boolean {
  return stack.some((frame) => frame.type === type)
}

function indexOf(bytes: Uint8Array, needle: number[], from: number, end: number): number {
  for (let i = from; i + needle.length <= end; i++) {
    let same = true
    for (let n = 0; n < needle.length; n++) {
      if (bytes[i + n] !== needle[n]) {
        same = false
        break
      }
    }
    if (same) return i
  }
  return -1
}

function decodeUtf16(bytes: Uint8Array, start: number, len: number): string {
  const count = len - (len % 2)
  let text = ''
  for (let i = 0; i < count; i += 2) text += String.fromCharCode(bytes[start + i] | (bytes[start + i + 1] << 8))
  return text
}

function decodeBytes(bytes: Uint8Array, start: number, len: number): string {
  let text = ''
  for (let i = 0; i < len; i++) text += String.fromCharCode(bytes[start + i])
  return text
}

function cleanText(value: string): string {
  const text = value
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
  return text.length > 4000 ? text.slice(0, 4000) : text
}

function readU16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0
}
