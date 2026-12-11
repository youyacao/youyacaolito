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
