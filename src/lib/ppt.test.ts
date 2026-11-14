import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { addSlide, addTextBox, blankPptx, deleteSlide, parsePpt, savePpt, setShapeText } from './ppt'

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="F6F1E6"/></a:solidFill></p:bgPr></p:bg>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="457200" y="274320"/><a:ext cx="8229600" cy="685800"/></a:xfrm>
        </p:spPr>
        <p:txBody>
          <a:bodyPr anchor="ctr"/>
          <a:p>
            <a:pPr algn="ctr"/>
            <a:r><a:rPr sz="3200" b="1"><a:solidFill><a:srgbClr val="1C1915"/></a:solidFill></a:rPr><a:t>第一</a:t></a:r>
            <a:r><a:rPr sz="3200" b="1"/><a:t>行</a:t></a:r>
          </a:p>
          <a:p><a:r><a:t>A &amp; B</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="4" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId1"/></p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="914400" y="1828800"/><a:ext cx="1828800" cy="1828800"/></a:xfrm>
        </p:spPr>
      </p:pic>
      <p:grpSp>
        <p:nvGrpSpPr><p:cNvPr id="5" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
        <p:grpSpPr>
          <a:xfrm>
            <a:off x="0" y="0"/>
            <a:ext cx="9144000" cy="6858000"/>
            <a:chOff x="0" y="0"/>
            <a:chExt cx="9144000" cy="6858000"/>
          </a:xfrm>
        </p:grpSpPr>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="6" name="Inner"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="3000000" cy="400000"/></a:xfrm></p:spPr>
          <p:txBody><a:bodyPr/><a:p><a:r><a:t>组内</a:t></a:r></a:p></p:txBody>
        </p:sp>
      </p:grpSp>
    </p:spTree>
  </p:cSld>
</p:sld>`

async function fixture(): Promise<ArrayBuffer> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
</Types>`,
  )
  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldSz cx="9144000" cy="6858000"/>
  <p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst>
</p:presentation>`,
  )
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
</Relationships>`,
  )
  zip.file('ppt/slides/slide1.xml', slideXml)
  zip.file(
    'ppt/slides/_rels/slide1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`,
  )
  zip.file('ppt/media/image1.png', PNG, { base64: true })
  return zip.generateAsync({ type: 'arraybuffer' })
}

async function slideText(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer)
  return zip.file('ppt/slides/slide1.xml')!.async('string')
}

describe('presentations', () => {
  it('reads position, style, pictures and grouped text', async () => {
    const deck = await parsePpt(await fixture())
    expect(deck.width).toBe(960)
    expect(deck.height).toBe(720)
    expect(deck.slides[0].bg).toBe('#f6f1e6')
    const title = deck.slides[0].shapes.find((shape) => shape.text.startsWith('第一行'))
    expect(title?.text).toBe('第一行\nA & B')
    expect(title?.align).toBe('center')
    expect(title?.bold).toBe(true)
    expect(title?.x).toBeCloseTo(48, 0)
    const grouped = deck.slides[0].shapes.find((shape) => shape.text === '组内')
    expect(grouped?.x).toBeCloseTo(96, 0)
    expect(grouped?.y).toBeCloseTo(96, 0)
    expect(deck.slides[0].images[0]?.src.startsWith('data:image/png;base64,')).toBe(true)
  })

  it('leaves untouched text in place and writes edits', async () => {
    const buf = await fixture()
    const deck = await parsePpt(buf)
    const saved = await savePpt(buf, deck.slides)
    expect(await slideText(await saved.arrayBuffer())).toBe(await slideText(buf))

    const index = deck.slides[0].shapes.findIndex((shape) => shape.text.startsWith('第一行'))
    const replaced = deck.slides.map((slide, i) => (i === 0 ? setShapeText(slide, index, '你好') : slide))
    const edited = await slideText(await (await savePpt(buf, replaced)).arrayBuffer())
    expect(edited).toContain('>你好<')
    expect(edited).not.toContain('第一')
    expect(edited).toContain('组内')

    const multiline = deck.slides.map((slide, i) => (i === 0 ? setShapeText(slide, index, '上\n下\n第三') : slide))
    const xml = await slideText(await (await savePpt(buf, multiline)).arrayBuffer())
    expect(xml).toContain('>上<')
    expect(xml).toContain('>下<')
    expect(xml).toContain('>第三<')
  })

  it('adds and deletes slides and text boxes', async () => {
    const buf = await fixture()
    const deck = await parsePpt(buf)
    const added = await addSlide(buf, deck.slides)
    expect(added.deck.slides).toHaveLength(2)
    expect(added.deck.slides[1].shapes.some((shape) => shape.text.includes('新幻灯片'))).toBe(true)
    const removed = await deleteSlide(added.buffer, added.deck.slides, 1)
    expect(removed.deck.slides).toHaveLength(1)
    await expect(deleteSlide(buf, deck.slides, 0)).rejects.toThrow(/至少保留/)
    const boxed = await addTextBox(buf, deck.slides, 0)
    expect(boxed.deck.slides[0].shapes.some((shape) => shape.text === '新文本')).toBe(true)
  })

  it('creates a blank deck that can be edited', async () => {
    const blank = await blankPptx()
    const deck = await parsePpt(blank)
    const index = deck.slides[0].shapes.findIndex((shape) => shape.text.includes('标题'))
    expect(index).toBeGreaterThanOrEqual(0)
    const slides = deck.slides.map((slide, i) => (i === 0 ? setShapeText(slide, index, '开场') : slide))
    const again = await parsePpt(await (await savePpt(blank, slides)).arrayBuffer())
    expect(again.slides[0].shapes.some((shape) => shape.text.includes('开场'))).toBe(true)
  })
})
