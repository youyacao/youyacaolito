const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('fs/promises')
const path = require('path')

const OPEN_FILTERS = [
  { name: '办公文件', extensions: ['docx', 'xlsx', 'xls', 'csv', 'pptx'] },
  { name: 'Word 文档', extensions: ['docx'] },
  { name: 'Excel 表格', extensions: ['xlsx', 'xls', 'csv'] },
  { name: 'PowerPoint 演示文稿', extensions: ['pptx'] },
]

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

app.setAppUserModelId('com.youyacao.lito')

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 860,
    minHeight: 560,
    show: false,
    title: '优雅草 Lito',
    backgroundColor: '#f3efe6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.removeMenu()
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.loadFile(path.join(__dirname, '../dist/index.html'))
  return win
}

function asBuffer(bytes) {
  if (Buffer.isBuffer(bytes)) return bytes
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes)
  if (ArrayBuffer.isView(bytes)) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  throw new Error('没有收到要保存的内容。')
}

function fileResult(filePath, data) {
  return {
    name: path.basename(filePath),
    path: filePath,
    bytes: data,
  }
}

ipcMain.handle('lito:open', async () => {
  const result = await dialog.showOpenDialog({
    title: '打开文件',
    properties: ['openFile'],
    filters: OPEN_FILTERS,
  })
  if (result.canceled || !result.filePaths[0]) return null
  return readPath(result.filePaths[0])
})

ipcMain.handle('lito:read', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return null
  try {
    return await readPath(filePath)
  } catch (err) {
    if (err && err.code === 'ENOENT') return null
    throw err
  }
})

ipcMain.handle('lito:save', async (_event, payload) => {
  const ext = String(payload?.ext || '').toLowerCase()
  const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext
  if (!cleanExt) throw new Error('没有确定要保存的格式。')
  let target = ''
  const given = typeof payload?.path === 'string' ? payload.path : ''
  const canOverwrite = !payload?.forcePicker && path.isAbsolute(given) && given.toLowerCase().endsWith(`.${cleanExt}`)
  if (canOverwrite) target = given
  if (!target) {
    const result = await dialog.showSaveDialog({
      title: '保存文件',
      defaultPath: typeof payload?.name === 'string' ? payload.name : `未命名.${cleanExt}`,
      filters: [{ name: '文件', extensions: [cleanExt] }],
    })
    if (result.canceled || !result.filePath) return null
    target = result.filePath.toLowerCase().endsWith(`.${cleanExt}`) ? result.filePath : `${result.filePath}.${cleanExt}`
  }
  await fs.writeFile(target, asBuffer(payload.bytes))
  return { name: path.basename(target), path: target }
})

async function readPath(filePath) {
  const data = await fs.readFile(filePath)
  if (data.length > 80 * 1024 * 1024) throw new Error('文件超过 80MB，这一版先不打开。')
  return fileResult(filePath, data)
}

app.whenReady().then(() => {
  const win = createWindow()
  app.on('second-instance', () => {
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
