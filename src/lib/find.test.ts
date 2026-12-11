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

import { describe, expect, it } from 'vitest'
import { nextHit, replaceLiteral, searchable } from './find'

describe('find and replace', () => {
  it('replaces every match without looking inside the new text', () => {
    expect(replaceLiteral('苹果和苹果', '苹果', '梨')).toEqual({ value: '梨和梨', count: 2 })
    expect(replaceLiteral('AbC abc', 'abc', '字')).toEqual({ value: '字 字', count: 2 })
    expect(replaceLiteral('查找', '查找', '查找替换')).toEqual({ value: '查找替换', count: 1 })
  })

  it('matches a formula by its result when the formula text does not contain the query', () => {
    expect(searchable('=SUM(B2:B3)', '5', '5')).toBe('5')
    expect(searchable('=SUM(B2:B3)', '5', 'SUM')).toBe('=SUM(B2:B3)')
    expect(searchable('苹果', '苹果', '梨')).toBeNull()
  })

  it('starts on the current cell and then moves to the next hit', () => {
    const hits = [
      { sheet: 0, r: 1, c: 0 },
      { sheet: 0, r: 4, c: 2 },
      { sheet: 1, r: 0, c: 0 },
    ]
    const first = nextHit(hits, null, { sheet: 0, r: 1, c: 0 })
    expect(first).toBe(0)
    expect(nextHit(hits, hits[0], hits[0])).toBe(1)
    expect(nextHit(hits, hits[2], hits[2])).toBe(0)
  })
})
