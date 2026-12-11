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
