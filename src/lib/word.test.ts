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

import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { docxToHtml, htmlToDocx, wordFileToHtml } from './word'

async function documentXml(blob: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  return zip.file('word/document.xml')!.async('string')
}

describe('word documents', () => {
  it('writes headings, bold text, lists and tables', async () => {
    const blob = await htmlToDocx(
      '<h1>标题</h1><p>你好 <strong>世界</strong></p><ul><li>甲</li><li>乙</li></ul><ol><li>第一</li></ol><table><tr><td>格</td></tr></table>',
      '测试.docx',
    )
    const xml = await documentXml(blob)
    expect(xml).toContain('标题')
    expect(xml).toContain('世界')
    expect(xml).toContain('甲')
    expect(xml).toContain('第一')
    expect(xml).toContain('格')
    expect(xml).toContain('<w:b')
  })

  it('reads a docx that still uses the old .doc name', async () => {
    const blob = await htmlToDocx('<p>旧文档</p>', '旧.doc')
    const html = await wordFileToHtml(await blob.arrayBuffer())
    expect(html).toContain('旧文档')
  })

  it('rejects a broken .doc', async () => {
    const bytes = new Uint8Array(512)
    bytes.set([0xd0, 0xcf, 0x11, 0xe0], 0)
    await expect(wordFileToHtml(bytes.buffer)).rejects.toThrow('打不开')
  })

  it('keeps heading, alignment and font size from a word file', async () => {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: '居中标题', size: 44 })],
            }),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun('靠右正文')],
            }),
          ],
        },
      ],
    })
    const html = await wordFileToHtml(await (await Packer.toBlob(doc)).arrayBuffer())
    expect(html).toContain('居中标题')
    expect(html).toContain('靠右正文')
    expect(html).toMatch(/<h1[^>]*text-align:\s*center/)
    expect(html).toMatch(/text-align:\s*right/)
    expect(html).toMatch(/font-size:\s*22pt/)
  })

  it('writes left, center, right and justified paragraphs', async () => {
    const blob = await htmlToDocx(
      '<h1 style="text-align:center">居中标题</h1><p align="right">靠右</p><p style="text-align:justify">两端</p><p style="text-align:left">靠左</p>',
      '对齐.docx',
    )
    const xml = await documentXml(blob)
    expect(xml).toContain('w:val="center"')
    expect(xml).toContain('w:val="right"')
    expect(xml).toContain('w:val="both"')
    expect(xml).toContain('w:val="left"')
    const html = await docxToHtml(await blob.arrayBuffer())
    expect(html).toMatch(/text-align:\s*center/)
    expect(html).toMatch(/text-align:\s*right/)
    expect(html).toMatch(/text-align:\s*justify/)
  })

  it('reads a document it wrote', async () => {
    const blob = await htmlToDocx('<h1>往返</h1><p>本地编辑</p>', '往返.docx')
    const html = await docxToHtml(await blob.arrayBuffer())
    expect(html).toContain('往返')
    expect(html).toContain('本地编辑')
  })
})
