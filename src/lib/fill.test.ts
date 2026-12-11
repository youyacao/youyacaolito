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
import { fillCells } from './fill'
import { formulaFor, shiftFormula } from './formula'

describe('fill handle', () => {
  it('extends a number and keeps a copy when ctrl is held', () => {
    const rows = [['1']]
    expect(fillCells(rows, { r1: 0, c1: 0, r2: 0, c2: 0 }, 3, 0, false).map((cell) => cell.value)).toEqual(['2', '3', '4'])
    expect(fillCells(rows, { r1: 0, c1: 0, r2: 0, c2: 0 }, 3, 0, true).map((cell) => cell.value)).toEqual(['1', '1', '1'])
  })

  it('continues the step of a column', () => {
    const rows = [['1'], ['3']]
    expect(fillCells(rows, { r1: 0, c1: 0, r2: 1, c2: 0 }, 3, 0, false).map((cell) => cell.value)).toEqual(['5', '7'])
  })

  it('copies text and increments a trailing number', () => {
    expect(fillCells([['苹果']], { r1: 0, c1: 0, r2: 0, c2: 0 }, 2, 0, false).map((cell) => cell.value)).toEqual(['苹果', '苹果'])
    expect(fillCells([['项目1']], { r1: 0, c1: 0, r2: 0, c2: 0 }, 2, 0, false).map((cell) => cell.value)).toEqual(['项目2', '项目3'])
  })

  it('shifts formula references unless copying exactly', () => {
    const rows = [['', '', '=A1+B1']]
    expect(fillCells(rows, { r1: 0, c1: 2, r2: 0, c2: 2 }, 1, 2, false)[0].value).toBe('=A2+B2')
    expect(fillCells(rows, { r1: 0, c1: 2, r2: 0, c2: 2 }, 1, 2, true)[0].value).toBe('=A1+B1')
    expect(shiftFormula('=$A1+B$1', 1, 1)).toBe('=$A2+C$1')
  })
})

describe('picked formulas', () => {
  it('joins checked cells with an operator or SUM', () => {
    expect(formulaFor('+', [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 0 }])).toBe('=A1+B1+A2')
    expect(formulaFor('SUM', [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }])).toBe('=SUM(A1:A3)')
    expect(formulaFor('*', [{ r: 0, c: 0 }, { r: 1, c: 0 }])).toBe('=A1*A2')
  })
})
