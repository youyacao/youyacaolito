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

import { downloadBlob } from './download'
import { KIND_META, ensureExt, type Kind } from './kind'

export function isAbort(err: unknown): boolean {
  return !!err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError'
}

export async function saveBlob(opts: {
  blob: Blob
  name: string
  kind: Kind
  handle?: FileSystemFileHandle
  forcePicker?: boolean
}): Promise<{ name: string; handle?: FileSystemFileHandle; via: 'handle' | 'picker' | 'download' }> {
  const meta = KIND_META[opts.kind]
  const filename = ensureExt(opts.name, meta.ext)
  const canOverwrite = !!opts.handle && opts.handle.name.toLowerCase().endsWith(meta.ext)
  if (!opts.forcePicker && canOverwrite && opts.handle) {
    try {
      const permission = await opts.handle.requestPermission?.({ mode: 'readwrite' })
      if (permission === 'denied') throw new Error('denied')
      const writable = await opts.handle.createWritable()
      await writable.write(opts.blob)
      await writable.close()
      return { name: opts.handle.name, handle: opts.handle, via: 'handle' }
    } catch (err) {
      if (isAbort(err)) throw err
    }
  }
  if (window.showSaveFilePicker) {
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: meta.description, accept: { [meta.mime]: [meta.ext] } }],
    })
    const writable = await handle.createWritable()
    await writable.write(opts.blob)
    await writable.close()
    return { name: handle.name, handle, via: 'picker' }
  }
  downloadBlob(opts.blob, filename)
  return { name: filename, via: 'download' }
}
