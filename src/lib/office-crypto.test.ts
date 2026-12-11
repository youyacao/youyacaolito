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

import { Buffer } from 'buffer'
import officeCrypto from 'officecrypto-tool'
import { describe, expect, it } from 'vitest'
import { decryptXlsx, encryptXlsx, WorkbookPasswordError } from './office-crypto'
import { readSheets, sheetsToBlob } from './sheetio'

const password = 'youyacao'

describe('encrypted workbooks', () => {
  it('opens a standard encrypted workbook and keeps the password on save', async () => {
    const plain = await workbook()
    const locked = officeCrypto.encrypt(Buffer.from(plain), { password, type: 'standard' })
    const opened = await readSheets(copy(locked), '总资料.xlsx', password)
    expect(opened[0].rows[1][0]).toBe('苹果')
    expect(opened[0].rows[1][1]).toBe('2')

    const saved = encryptXlsx(plain, password)
    const roundTrip = await officeCrypto.decrypt(Buffer.from(saved), { password })
    const again = await readSheets(copy(roundTrip), '总资料.xlsx')
    expect(again[0].rows[0][0]).toBe('名称')
  })

  it('asks again when the password is wrong', async () => {
    const locked = officeCrypto.encrypt(Buffer.from(await workbook()), { password, type: 'standard' })
    expect(() => decryptXlsx(copy(locked))).toThrow(WorkbookPasswordError)
    expect(() => decryptXlsx(copy(locked), 'wrong-password')).toThrow(WorkbookPasswordError)
  })
})

async function workbook(): Promise<ArrayBuffer> {
  const blob = await sheetsToBlob([
    {
      name: '工作表1',
      rows: [
        ['名称', '数量'],
        ['苹果', '2'],
      ],
      rowCount: 20,
      colCount: 8,
    },
  ])
  return blob.arrayBuffer()
}

function copy(value: Buffer | Uint8Array): ArrayBuffer {
  return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
}
