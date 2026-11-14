import { describe, expect, it } from 'vitest'
import { cleanSheetName, deleteRow, getCell, insertRow, pasteBlock, setCell, viewSize } from './grid'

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

  it('sizes an empty sheet and cleans names', () => {
    expect(viewSize([])).toEqual({ rowCount: 40, colCount: 16 })
    expect(cleanSheetName('销售/表', ['销售表'])).toBe('销售表 2')
    expect(cleanSheetName('abcdefghijabcdefghijabcdefghijXXX', [])).toHaveLength(31)
  })
})
