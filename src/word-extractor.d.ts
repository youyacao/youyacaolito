declare module 'word-extractor/lib/buffer-reader.js' {
  export default class BufferReader {
    constructor(buffer: Uint8Array)
    open(): Promise<void>
    close(): Promise<void>
    read(buffer: Uint8Array, offset: number, length: number, position: number): Promise<Uint8Array & { readUInt16BE: (offset: number) => number }>
  }
}

declare module 'word-extractor/lib/word-ole-extractor.js' {
  export default class WordOleExtractor {
    extract(reader: unknown): Promise<{ getBody: () => string }>
  }
}

