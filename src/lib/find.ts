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

export type CellPos = { sheet: number; r: number; c: number }

export function replaceLiteral(text: string, query: string, replacement: string): { value: string; count: number } {
  if (!query) return { value: text, count: 0 }
  const needle = query.toLowerCase()
  const lower = text.toLowerCase()
  let count = 0
  let out = ''
  let index = 0
  while (index < text.length) {
    const at = lower.indexOf(needle, index)
    if (at < 0) {
      out += text.slice(index)
      break
    }
    out += text.slice(index, at) + replacement
    count += 1
    index = at + query.length
  }
  return { value: out, count }
}

export function searchable(raw: string, shownText: string, query: string): string | null {
  if (!query) return null
  const needle = query.toLowerCase()
  if (raw.toLowerCase().includes(needle)) return raw
  if (shownText.toLowerCase().includes(needle)) return shownText
  return null
}

export function nextHit(hits: CellPos[], cursor: CellPos | null, current: CellPos): number {
  if (!hits.length) return -1
  const origin = cursor ?? current
  let index = hits.findIndex((hit) => comparePos(hit, origin) >= 0)
  if (index < 0) index = 0
  if (cursor && samePos(hits[index], cursor)) index = (index + 1) % hits.length
  return index
}

function comparePos(left: CellPos, right: CellPos): number {
  if (left.sheet !== right.sheet) return left.sheet - right.sheet
  if (left.r !== right.r) return left.r - right.r
  return left.c - right.c
}

function samePos(left: CellPos, right: CellPos): boolean {
  return left.sheet === right.sheet && left.r === right.r && left.c === right.c
}
