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
import BufferReader from 'word-extractor/lib/buffer-reader.js'
import WordOleExtractor from 'word-extractor/lib/word-ole-extractor.js'

export async function extractDoc(source: Uint8Array): Promise<{ getBody: () => string }> {
  const reader = new BufferReader(Buffer.from(source))
  const header = Buffer.alloc(512)
  try {
    await reader.open()
    const probe = await reader.read(header, 0, 512, 0)
    if (probe.readUInt16BE(0) !== 0xd0cf) throw new Error('不是旧版 Word 文件')
    return await new WordOleExtractor().extract(reader)
  } finally {
    await reader.close()
  }
}
