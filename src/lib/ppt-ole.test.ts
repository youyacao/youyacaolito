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
import { describe, expect, it } from 'vitest'
import { parsePpt } from './ppt'
import { pptOleToPptx } from './ppt-ole'

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function atom(type: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(type, 2)
  header.writeUInt32LE(payload.length, 4)
  return Buffer.concat([header, payload])
}

function container(type: number, body: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt16LE(0x000f, 0)
  header.writeUInt16LE(type, 2)
  header.writeUInt32LE(body.length, 4)
  return Buffer.concat([header, body])
}

function ole(stream: Buffer): ArrayBuffer {
  const book = CFB.utils.cfb_new()
  CFB.utils.cfb_add(book, 'PowerPoint Document', stream)
  const written = CFB.write(book) as Uint8Array
  return written.buffer.slice(written.byteOffset, written.byteOffset + written.byteLength) as ArrayBuffer
}

describe('legacy presentations', () => {
  it('opens a binary ppt with slide text and an embedded picture', async () => {
    const title = Buffer.from('旧版标题\u0000', 'utf16le')
    const note = Buffer.from('备注不显示\u0000', 'utf16le')
    const png = Buffer.from(PNG, 'base64')
    const slide = container(
      1006,
      Buffer.concat([atom(4000, title), atom(4008, Buffer.from('Body')), container(1010, atom(4000, note)), atom(0x0f1a, png)]),
    )
    const deck = await parsePpt(await pptOleToPptx(ole(container(1000, slide))))
    expect(deck.slides).toHaveLength(1)
    expect(deck.slides[0].shapes.map((shape) => shape.text)).toEqual(['旧版标题', 'Body'])
    expect(deck.slides[0].images.some((image) => image.src.startsWith('data:image/png'))).toBe(true)
    expect(deck.slides[0].shapes.some((shape) => shape.text.includes('备注'))).toBe(false)
  })

  it('uses the outline when the file has no slide container', async () => {
    const text = Buffer.from('大纲内容\u0000', 'utf16le')
    const list = container(4080, Buffer.concat([atom(1011, Buffer.alloc(20)), atom(4000, text)]))
    const deck = await parsePpt(await pptOleToPptx(ole(container(1000, list))))
    expect(deck.slides[0].shapes.some((shape) => shape.text.includes('大纲内容'))).toBe(true)
  })
})