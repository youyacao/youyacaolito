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
import { openSizeError } from './files'

const MB = 1024 * 1024

describe('open size', () => {
  it('opens a presentation larger than 80MB', () => {
    expect(openSizeError('slide', 80 * MB + 1)).toBeNull()
    expect(openSizeError('slide', 200 * MB)).toBeNull()
  })

  it('still stops a presentation over 2GB', () => {
    expect(openSizeError('slide', 2 * 1024 * MB + 1)).toBe('这份演示文稿超过 2GB，这一版先不打开。')
  })

  it('opens a workbook larger than 80MB and still limits Word', () => {
    expect(openSizeError('sheet', 80 * MB + 1)).toBeNull()
    expect(openSizeError('sheet', 200 * MB)).toBeNull()
    expect(openSizeError('sheet', 2 * 1024 * MB + 1)).toBe('这份表格超过 2GB，这一版先不打开。')
    expect(openSizeError('word', 80 * MB + 1)).toBe('文件超过 80MB，这一版先不打开。')
    expect(openSizeError('word', 80 * MB)).toBeNull()
  })
})
