import { describe, expect, it } from 'vitest'
import { createGridView } from './formula'
import { readSheets, rowsToCsv, sheetsToBlob } from './sheetio'

describe('workbooks', () => {
  it('keeps text, numbers and formulas', async () => {
    const blob = await sheetsToBlob([
      {
        name: '工作表1',
        rows: [
          ['名称', '数量'],
          ['苹果', '2'],
          ['梨', '3'],
          ['合计', '=SUM(B2:B3)'],
        ],
        rowCount: 40,
        colCount: 16,
      },
    ])
    const back = await readSheets(await blob.arrayBuffer(), 't.xlsx')
    expect(back[0].rows[0][0]).toBe('名称')
    expect(back[0].rows[1][1]).toBe('2')
    expect(back[0].rows[3][1].replace(/\s/g, '').toUpperCase()).toContain('SUM(B2:B3)')
    expect(createGridView(back[0].rows)(3, 1)).toBe('5')
  })

  it('reads utf-8 csv', async () => {
    const bytes = new TextEncoder().encode('名称,数量\n苹果,2\n')
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const sheets = await readSheets(buffer, 'a.csv')
    expect(sheets[0].rows[0][0]).toBe('名称')
    expect(sheets[0].rows[1][1]).toBe('2')
  })

  it('keeps cell fill and text color', async () => {
    const blob = await sheetsToBlob([
      {
        name: '工作表1',
        rows: [['标题', '']],
        rowCount: 8,
        colCount: 4,
        styles: { '0:0': { fill: '#F6E7C1', color: '#8C2F2F' }, '2:1': { fill: '#D9EAD3' } },
      },
    ])
    const back = await readSheets(await blob.arrayBuffer(), '颜色.xlsx')
    expect(back[0].styles?.['0:0']).toEqual({ fill: '#f6e7c1', color: '#8c2f2f' })
    expect(back[0].styles?.['2:1']).toEqual({ fill: '#d9ead3' })
    expect(back[0].rows[0][0]).toBe('标题')
  })

  it('exports displayed values', () => {
    const csv = rowsToCsv([
      ['2', '3'],
      ['=A1+B1', ''],
    ])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('5')
  })
})
