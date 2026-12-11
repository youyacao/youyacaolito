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
import { addrName, colToIndex, createGridView, indexToCol, parseAddr } from './formula'

function viewOf(rows: string[][]) {
  return createGridView(rows)
}

describe('addresses', () => {
  it('converts column letters', () => {
    expect(indexToCol(0)).toBe('A')
    expect(indexToCol(25)).toBe('Z')
    expect(indexToCol(26)).toBe('AA')
    expect(colToIndex('AA')).toBe(26)
    expect(parseAddr('$B$2')).toEqual({ r: 1, c: 1 })
    expect(addrName(0, 0)).toBe('A1')
  })
})

describe('formulas', () => {
  const rows = [
    ['1', '2', '苹果'],
    ['4', '文本', '=A1+B1'],
    ['=A1+A2', '=1/0', '=B2'],
    ['=A3', '', ''],
  ]
  const view = viewOf(rows)

  it('does arithmetic with precedence and parentheses', () => {
    expect(viewOf([['=1+2*3']])(0, 0)).toBe('7')
    expect(viewOf([['=(1+2)*3']])(0, 0)).toBe('9')
    expect(viewOf([['=-5+2']])(0, 0)).toBe('-3')
    expect(viewOf([['= ( 2 + 3 ) * 4']])(0, 0)).toBe('20')
    expect(viewOf([['=2--3']])(0, 0)).toBe('5')
  })

  it('reads cells and nested formulas', () => {
    expect(view(1, 2)).toBe('3')
    expect(view(2, 0)).toBe('5')
    expect(view(2, 2)).toBe('文本')
    expect(view(3, 0)).toBe('5')
  })

  it('evaluates common functions', () => {
    const sheet = viewOf([
      ['2', '4', ''],
      ['6', '苹果', ''],
      ['=SUM(A1:A2)', '=AVERAGE(A1:B1)', '=MIN(A1:A2)'],
      ['=MAX(A1:B1)', '=COUNT(A1:B2)', '=SUM(A1:A2, 5)'],
      ['=ROUND(10/3, 2)', '=ABS(-4)', '=average(a1:a2)'],
    ])
    expect(sheet(2, 0)).toBe('8')
    expect(sheet(2, 1)).toBe('3')
    expect(sheet(2, 2)).toBe('2')
    expect(sheet(3, 0)).toBe('4')
    expect(sheet(3, 1)).toBe('3')
    expect(sheet(3, 2)).toBe('13')
    expect(sheet(4, 0)).toBe('3.33')
    expect(sheet(4, 1)).toBe('4')
    expect(sheet(4, 2)).toBe('4')
  })

  it('reports errors and keeps unknown formulas as errors without throwing', () => {
    expect(view(2, 1)).toBe('#DIV/0!')
    expect(viewOf([['=1/0']])(0, 0)).toBe('#DIV/0!')
    expect(viewOf([['苹果', '=A1+1']])(0, 1)).toBe('#VALUE!')
    expect(viewOf([['=IF(1,2,3)']])(0, 0)).toBe('#NAME?')
    expect(viewOf([['=SUM()']])(0, 0)).toBe('0')
    expect(viewOf([['', '=AVERAGE(A1:A1)']])(0, 1)).toBe('#DIV/0!')
    const cycle = viewOf([
      ['=B1', '=A1'],
    ])
    expect(cycle(0, 0)).toBe('#CYCLE!')
    expect(viewOf([['=A1']])(0, 0)).toBe('#CYCLE!')
  })

  it('lets SUM ignore text and blanks but propagate errors', () => {
    expect(viewOf([['1', '苹果', '', '=SUM(A1:C1)']])(0, 3)).toBe('1')
    expect(viewOf([['=1/0', '=SUM(A1)']])(0, 1)).toBe('#DIV/0!')
  })
})
