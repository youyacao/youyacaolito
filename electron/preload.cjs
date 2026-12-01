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
