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

import { existsSync, readFileSync } from 'fs'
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
    expect(back[0].styles?.['0:0']).toMatchObject({ fill: '#f6e7c1', color: '#8c2f2f' })
    expect(back[0].styles?.['2:1']).toMatchObject({ fill: '#d9ead3' })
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

  it('keeps borders, bold text and merged cells', async () => {
    const blob = await sheetsToBlob([
      {
        name: '工作表1',
        rows: [['标题', ''], ['1', '2']],
        rowCount: 8,
        colCount: 4,
        styles: {
          '0:0': { bold: true, align: 'center', top: 'thin', right: 'thin', bottom: 'thin', left: 'thin' },
          '1:0': { left: 'thin', bottom: 'thin' },
          '1:1': { right: 'thin', bottom: 'thin' },
        },
        merges: [{ r: 0, c: 0, rs: 1, cs: 2 }],
        widths: [88],
      },
    ])
    const back = await readSheets(await blob.arrayBuffer(), '框.xlsx')
    expect(back[0].styles?.['0:0']).toMatchObject({ bold: true, align: 'center', top: 'thin', bottom: 'thin' })
    expect(back[0].styles?.['1:0']?.left).toBe('thin')
    expect(back[0].merges?.[0]).toEqual({ r: 0, c: 0, rs: 1, cs: 2 })
    expect(back[0].widths?.[0]).toBeGreaterThan(70)
  })

  it('keeps the original borders in the sample workbooks', async () => {
    const dir = 'd:/soft/xwechat_files/YIGEDANDAN123_b579/msg/file/2026-12/1成都市一颗优雅草2025-资料清单/1成都市一颗优雅草2025-资料清单'
    const xlsx = `${dir}/基础性档案-沟通记录.xlsx`
    const xls = `${dir}/企业往来询证函-.xls`
    if (!existsSync(xlsx) || !existsSync(xls)) return
    const xlsxBytes = readFileSync(xlsx)
    const framed = await readSheets(xlsxBytes.buffer.slice(xlsxBytes.byteOffset, xlsxBytes.byteOffset + xlsxBytes.byteLength) as ArrayBuffer, '基础性档案-沟通记录.xlsx')
    const looks = Object.values(framed[0].styles ?? {})
    expect(looks.filter((look) => look.top || look.right || look.bottom || look.left).length).toBeGreaterThan(20)
    expect(looks.some((look) => look.bold)).toBe(true)
    expect(framed[0].merges?.length).toBeGreaterThan(0)
    const xlsBytes = readFileSync(xls)
    const legacy = await readSheets(xlsBytes.buffer.slice(xlsBytes.byteOffset, xlsBytes.byteOffset + xlsBytes.byteLength) as ArrayBuffer, '企业往来询证函-.xls')
    const bordered = legacy.reduce((sum, sheet) => sum + Object.values(sheet.styles ?? {}).filter((look) => look.top || look.right || look.bottom || look.left).length, 0)
    expect(bordered).toBeGreaterThan(10)
    expect(legacy.some((sheet) => (sheet.merges?.length ?? 0) > 0)).toBe(true)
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
