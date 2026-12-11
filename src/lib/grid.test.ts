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
import { cleanSheetName, deleteRow, getCell, insertRow, paintLooks, pasteBlock, setCell, shiftLooks, viewSize } from './grid'

describe('grid edits', () => {
  it('sets and trims cells', () => {
    let rows = setCell([], 0, 1, 'B')
    expect(getCell(rows, 0, 1)).toBe('B')
    rows = setCell(rows, 0, 1, '')
    expect(rows).toEqual([])
  })

  it('inserts a row and shifts later cells', () => {
    let rows = setCell([], 0, 0, 'A')
    rows = setCell(rows, 1, 0, 'C')
    rows = insertRow(rows, 1)
    expect(getCell(rows, 2, 0)).toBe('C')
    expect(getCell(rows, 1, 0)).toBe('')
  })

  it('deletes a row and pastes a block', () => {
    const rows = setCell(setCell([], 0, 0, 'A'), 1, 0, 'B')
    expect(getCell(deleteRow(rows, 0), 0, 0)).toBe('B')
    const pasted = pasteBlock([], 0, 0, '甲\t1\n乙\t2\n')
    expect(getCell(pasted.rows, 1, 1)).toBe('2')
    expect(pasted.height).toBe(2)
    expect(pasted.width).toBe(2)
  })

  it('paints a range and shifts it with rows', () => {
    const painted = paintLooks(undefined, 0, 0, 0, 1, { fill: '#F6E7C1', color: '#8C2F2F' })
    expect(painted?.['0:0']).toEqual({ fill: '#F6E7C1', color: '#8C2F2F' })
    expect(painted?.['0:1']?.fill).toBe('#F6E7C1')
    const shifted = shiftLooks(painted, 'row', 0, 1)
    expect(shifted?.['1:0']?.color).toBe('#8C2F2F')
    expect(shifted?.['0:0']).toBeUndefined()
    const cleared = paintLooks(shifted, 1, 0, 1, 0, { fill: null, color: null })
    expect(cleared?.['1:0']).toBeUndefined()
  })

  it('sizes an empty sheet and cleans names', () => {
    expect(viewSize([])).toEqual({ rowCount: 40, colCount: 16 })
    expect(cleanSheetName('销售/表', ['销售表'])).toBe('销售表 2')
    expect(cleanSheetName('abcdefghijabcdefghijabcdefghijXXX', [])).toHaveLength(31)
  })
})
