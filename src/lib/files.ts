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

import { blankSheet, type SheetTab } from './grid'
import { ensureExt, type Kind } from './kind'
import { isEncryptedXlsx } from './office-crypto'
import { pptOleToPptx } from './ppt-ole'
import { blankPptx, parsePpt, type Deck } from './ppt'
import { readSheets } from './sheetio'
import type { OpenDoc } from '../types'
import { wordFileToHtml } from './word'

export function createWord(): OpenDoc {
  return {
    id: crypto.randomUUID(),
    kind: 'word',
    name: '未命名.docx',
    dirty: false,
    wordHtml: '<p><br></p>',
  }
}

export function createSheet(): OpenDoc {
  return {
    id: crypto.randomUUID(),
    kind: 'sheet',
    name: '未命名.xlsx',
    dirty: false,
    sheets: [blankSheet()],
  }
}

export async function createSlide(): Promise<OpenDoc> {
  const slideBuffer = await blankPptx()
  const deck = await parsePpt(slideBuffer)
  return {
    id: crypto.randomUUID(),
    kind: 'slide',
    name: '未命名.pptx',
    dirty: false,
    slideBuffer,
    deck,
  }
}

const GENERAL_LIMIT = 80 * 1024 * 1024
const SLIDE_LIMIT = 2 * 1024 * 1024 * 1024

export function openSizeError(kind: Kind, byteLength: number): string | null {
  if (kind === 'slide' || kind === 'sheet') {
    if (byteLength > SLIDE_LIMIT) return kind === 'sheet' ? '这份表格超过 2GB，这一版先不打开。' : '这份演示文稿超过 2GB，这一版先不打开。'
    return null
  }
  if (byteLength > GENERAL_LIMIT) return '文件超过 80MB，这一版先不打开。'
  return null
}

export async function openArrayBuffer(
  name: string,
  buffer: ArrayBuffer,
  handle?: FileSystemFileHandle,
  password?: string,
): Promise<OpenDoc> {
  const kind = detectKind(name, buffer)
  const tooLarge = openSizeError(kind, buffer.byteLength)
  if (tooLarge) throw new Error(tooLarge)
  const id = crypto.randomUUID()
  const lower = name.toLowerCase()
  const nextName =
    kind === 'sheet' && !lower.endsWith('.xlsx')
      ? ensureExt(name.replace(/\.[^.]+$/, ''), '.xlsx')
      : kind === 'word' && lower.endsWith('.doc')
        ? ensureExt(name.replace(/\.[^.]+$/, ''), '.docx')
        : name
  try {
    if (kind === 'word') {
      return { id, kind, name: nextName, handle, dirty: false, wordHtml: await wordFileToHtml(buffer) }
    }
    if (kind === 'sheet') {
      const locked = name.toLowerCase().endsWith('.xlsx') && isEncryptedXlsx(buffer)
      return {
        id,
        kind,
        name: nextName,
        handle,
        dirty: false,
        sheets: await readSheets(buffer, name, password),
        sheetPassword: locked ? password : undefined,
      }
    }
    const legacy = lower.endsWith('.ppt') && !zipBytes(buffer)
    const slideBuffer = legacy ? await pptOleToPptx(buffer) : buffer
    const slideName = lower.endsWith('.ppt') ? ensureExt(name.replace(/\.[^.]+$/, ''), '.pptx') : nextName
    return { id, kind, name: slideName, handle, dirty: false, slideBuffer, deck: await parsePpt(slideBuffer) }
  } catch (err) {
    if (err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)) throw err
    throw new Error(fallbackMessage(kind))
  }
}

function detectKind(name: string, buffer: ArrayBuffer): Kind {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  const head = new Uint8Array(buffer.slice(0, 8))
  const zip = head[0] === 0x50 && head[1] === 0x4b
  const ole = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0
  if (ext === 'docm') throw new Error('带宏的 Word 还不能直接打开，请先另存为 .docx。')
  if (ext === 'pptm') throw new Error('带宏的演示文稿还不能直接打开，请先另存为 .pptx。')
  if (ext === 'xlsm' || ext === 'xltm') throw new Error('带宏的表格还不能直接打开，请先另存为 .xlsx。')
  if (ext === 'ppt') {
    if (!zip && !ole) throw new Error('这个演示文稿打不开，可能已损坏。')
    return 'slide'
  }
  if (ext === 'doc') {
    if (!zip && !ole) throw new Error('这个 Word 文件打不开，可能已损坏或已加密。')
    return 'word'
  }
  if (ext === 'docx') {
    if (!zip && !ole) throw new Error('这个 Word 文件不是 .docx，可能已加密或损坏。')
    return 'word'
  }
  if (ext === 'pptx') {
    if (!zip) throw new Error('这个演示文稿不是 .pptx，可能是旧版或加密文件。')
    return 'slide'
  }
  if (ext === 'xlsx') {
    if (!zip && !ole) throw new Error('这个表格不是 .xlsx，可能已损坏。')
    return 'sheet'
  }
  if (ext === 'xls' || ext === 'csv') return 'sheet'
  throw new Error('请打开 Word（.doc / .docx）、表格（.xlsx / .xls / .csv）或演示文稿（.ppt / .pptx）。')
}

function zipBytes(buffer: ArrayBuffer): boolean {
  const head = new Uint8Array(buffer.slice(0, 2))
  return head[0] === 0x50 && head[1] === 0x4b
}

function fallbackMessage(kind: Kind): string {
  if (kind === 'word') return '这个 Word 文件打不开，可能已损坏，或不是 .doc / .docx。'
  if (kind === 'sheet') return '这个表格打不开，可能已损坏。'
  return '这个演示文稿打不开，可能已损坏，或不是 .ppt / .pptx。'
}

export type { SheetTab, Deck }
