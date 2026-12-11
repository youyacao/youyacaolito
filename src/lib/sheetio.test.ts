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
import * as XLSX from 'xlsx'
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

  it('opens a workbook whose used range is far larger than the cells', async () => {
    const sheet: XLSX.WorkSheet = {
      A1: { t: 's', v: '在' },
      B60000: { t: 's', v: '远' },
    }
    sheet['!ref'] = 'A1:B60000'
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, sheet, '大表')
    const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
    const back = await readSheets(out, 'large.xlsx')
    expect(back[0].rows[0][0]).toBe('在')
    expect(back[0].rows[59999][1]).toBe('远')
    expect(back[0].colCount).toBeLessThan(40)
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
