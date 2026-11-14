import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { docxToHtml, htmlToDocx } from './word'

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

  it('reads a document it wrote', async () => {
    const blob = await htmlToDocx('<h1>往返</h1><p>本地编辑</p>', '往返.docx')
    const html = await docxToHtml(await blob.arrayBuffer())
    expect(html).toContain('往返')
    expect(html).toContain('本地编辑')
  })
})
