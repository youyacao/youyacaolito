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

const { contextBridge, ipcRenderer, webUtils } = require('electron')

function toArrayBuffer(data) {
  if (data instanceof ArrayBuffer) return data
  const view = ArrayBuffer.isView(data) ? data : new Uint8Array(data)
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)
}

contextBridge.exposeInMainWorld('litoDesktop', {
  pickOpen: async (kind) => {
    const file = await ipcRenderer.invoke('lito:open', kind || 'word')
    return file ? { name: file.name, path: file.path, bytes: toArrayBuffer(file.bytes) } : null
  },
  pickPaths: (kind) => ipcRenderer.invoke('lito:pick-paths', kind || 'all'),
  openPath: (filePath) => ipcRenderer.invoke('lito:open-path-window', filePath),
  openBlank: (kind) => ipcRenderer.invoke('lito:open-blank-window', kind),
  takeBlank: () => ipcRenderer.invoke('lito:take-blank'),
  armClose: () => ipcRenderer.send('lito:arm-close'),
  finishClose: () => ipcRenderer.send('lito:finish-close'),
  onAskClose: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('lito:ask-close', listener)
    return () => ipcRenderer.removeListener('lito:ask-close', listener)
  },
  readFile: async (filePath) => {
    const file = await ipcRenderer.invoke('lito:read', filePath)
    return file ? { name: file.name, path: file.path, bytes: toArrayBuffer(file.bytes) } : null
  },
  saveFile: (opts) => ipcRenderer.invoke('lito:save', opts),
  takeLaunchFile: () => ipcRenderer.invoke('lito:take-launch-file'),
  onOpenPath: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('lito:open-path', listener)
    return () => ipcRenderer.removeListener('lito:open-path', listener)
  },
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || ''
    } catch {
      return ''
    }
  },
  cacheInfo: () => ipcRenderer.invoke('lito:cache-info'),
  setCacheDir: (dir) => ipcRenderer.invoke('lito:set-cache-dir', dir),
  pickDirectory: () => ipcRenderer.invoke('lito:pick-directory'),
  relaunch: () => ipcRenderer.invoke('lito:relaunch'),
  setTaskIcon: (kind, filePath) => ipcRenderer.invoke('lito:set-task-icon', kind, filePath || ''),
})
