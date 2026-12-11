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

import JSZip from 'jszip'

export async function renderSlide(node: HTMLElement): Promise<HTMLCanvasElement> {
  const images = [...node.querySelectorAll('img')]
  await Promise.all(
    images.map(
      (img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.onload = () => resolve()
              img.onerror = () => resolve()
            }),
    ),
  )
  const { default: html2canvas } = await import('html2canvas')
  return html2canvas(node, {
    backgroundColor: '#ffffff',
    scale: 2,
    useCORS: true,
  })
}

export function paintWatermark(canvas: HTMLCanvasElement, text: string) {
  const mark = text.trim()
  if (!mark) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const size = Math.max(28, Math.round(canvas.width / 18))
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(-Math.PI / 6)
  ctx.font = `600 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`
  ctx.fillStyle = 'rgba(40, 40, 40, 0.22)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const stepX = Math.max(ctx.measureText(mark).width + size * 2, size * 8)
  const stepY = size * 4
  const span = Math.hypot(canvas.width, canvas.height)
  for (let y = -span; y <= span; y += stepY) {
    for (let x = -span; x <= span; x += stepX) ctx.fillText(mark, x, y)
  }
  ctx.restore()
}

export async function canvasesToPdf(canvases: HTMLCanvasElement[]): Promise<Blob> {
  if (!canvases.length) throw new Error('没有可导出的幻灯片。')
  const { jsPDF } = await import('jspdf')
  const first = canvases[0]
  const pdf = new jsPDF({
    unit: 'px',
    format: [first.width, first.height],
    orientation: first.width >= first.height ? 'landscape' : 'portrait',
    hotfixes: ['px_scaling'],
  })
  canvases.forEach((canvas, index) => {
    if (index > 0) pdf.addPage([canvas.width, canvas.height], canvas.width >= canvas.height ? 'l' : 'p')
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, canvas.width, canvas.height)
  })
  return pdf.output('blob')
}

export async function canvasesToImages(
  canvases: HTMLCanvasElement[],
  ext: 'png' | 'jpg',
  base: string,
): Promise<{ blob: Blob; filename: string }> {
  const mime = ext === 'png' ? 'image/png' : 'image/jpeg'
  if (canvases.length === 1) {
    return { blob: await canvasBlob(canvases[0], mime), filename: `${base}.${ext}` }
  }
  const zip = new JSZip()
  for (let index = 0; index < canvases.length; index += 1) {
    zip.file(`幻灯片${index + 1}.${ext}`, await canvasBlob(canvases[index], mime))
  }
  return { blob: await zip.generateAsync({ type: 'blob' }), filename: `${base}-${ext}.zip` }
}

function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('没有生成图像。'))), type, 0.92)
  })
}
