import type { SheetTab } from './lib/grid'
import type { Kind } from './lib/kind'
import type { Deck } from './lib/ppt'

export type { Kind, SheetTab, Deck }

export type OpenDoc = {
  id: string
  kind: Kind
  name: string
  dirty: boolean
  handle?: FileSystemFileHandle
  desktopPath?: string
  wordHtml?: string
  sheets?: SheetTab[]
  sheetPassword?: string
  slideBuffer?: ArrayBuffer
  deck?: Deck
}

export type EditorApi = {
  getBlob: (filename: string) => Promise<Blob>
}
