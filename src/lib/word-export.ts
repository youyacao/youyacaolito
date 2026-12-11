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

export async function pageToPng(page: HTMLElement): Promise<Blob> {
  const canvas = await renderPage(page)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('没有生成 PNG 图像。')
  return blob
}

export async function pageToPdf(page: HTMLElement): Promise<Blob> {
  const canvas = await renderPage(page)
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const image = canvas.toDataURL('image/jpeg', 0.92)
  const imageHeight = (canvas.height * pageWidth) / canvas.width
  let remaining = imageHeight
  let offset = 0
  pdf.addImage(image, 'JPEG', 0, offset, pageWidth, imageHeight)
  remaining -= pageHeight
  while (remaining > 8) {
    offset -= pageHeight
    pdf.addPage()
    pdf.addImage(image, 'JPEG', 0, offset, pageWidth, imageHeight)
    remaining -= pageHeight
  }
  return pdf.output('blob')
}

async function renderPage(page: HTMLElement): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas')
  return html2canvas(page, {
    backgroundColor: '#ffffff',
    scale: 2,
    useCORS: true,
    onclone: (doc) => {
      doc.querySelectorAll('.page').forEach((node) => node.removeAttribute('contenteditable'))
    },
  })
}
