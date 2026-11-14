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
