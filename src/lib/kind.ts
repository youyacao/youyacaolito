export type Kind = 'word' | 'sheet' | 'slide'

export const KIND_META: Record<
  Kind,
  { label: string; ext: string; mime: string; description: string }
> = {
  word: {
    label: 'Word',
    ext: '.docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    description: 'Word 文档',
  },
  sheet: {
    label: '表格',
    ext: '.xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    description: 'Excel 表格',
  },
  slide: {
    label: '演示',
    ext: '.pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    description: 'PowerPoint 演示文稿',
  },
}

export function ensureExt(name: string, ext: string): string {
  if (name.toLowerCase().endsWith(ext)) return name
  const stripped = name.replace(/\.[^.\\/]+$/, '')
  return `${stripped || '未命名'}${ext}`
}
