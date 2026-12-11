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

const { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } = require('electron')
const fs = require('fs/promises')
const fsSync = require('fs')
const path = require('path')

function settingsFile() {
  return path.join(app.getPath('appData'), 'YouyacaoLito', 'settings.json')
}

function readAppSettings() {
  try {
    const raw = JSON.parse(fsSync.readFileSync(settingsFile(), 'utf8'))
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

function writeAppSettings(next) {
  const file = settingsFile()
  fsSync.mkdirSync(path.dirname(file), { recursive: true })
  fsSync.writeFileSync(file, JSON.stringify(next, null, 2))
}

function usableDir(dir) {
  if (typeof dir !== 'string') return ''
  const trimmed = dir.trim()
  if (!trimmed || !path.isAbsolute(trimmed) || /^[a-zA-Z]:$/.test(trimmed)) return ''
  return trimmed
}

const defaultSessionDir = app.getPath('sessionData')
const bootCache = usableDir(readAppSettings().cacheDir)
if (bootCache) {
  try {
    fsSync.mkdirSync(bootCache, { recursive: true })
    const existing = fsSync.existsSync(bootCache) ? fsSync.statSync(bootCache) : null
    if (!existing || existing.isDirectory()) {
      app.setPath('sessionData', bootCache)
      app.commandLine.appendSwitch('disk-cache-dir', path.join(bootCache, 'Cache'))
    }
  } catch {
    // Keep the default cache if the chosen folder cannot be used yet.
  }
}

const OPEN_FILTERS = [
  { name: '办公文件', extensions: ['doc', 'docx', 'xlsx', 'xls', 'csv', 'ppt', 'pptx'] },
  { name: 'Word 文档', extensions: ['doc', 'docx'] },
  { name: 'Excel 表格', extensions: ['xlsx', 'xls', 'csv'] },
  { name: 'PowerPoint 演示文稿', extensions: ['ppt', 'pptx'] },
]

const OPEN_EXT = /\.(doc|docx|xls|xlsx|csv|ppt|pptx)$/i

function fileFromArgv(argv) {
  for (const raw of argv.slice(1)) {
    if (!raw || raw.startsWith('-')) continue
    const arg = raw.trim().replace(/^"(.*)"$/, '$1')
    if (OPEN_EXT.test(arg)) return path.resolve(arg)
  }
  return ''
}

function fileFromLaunch(argv, data) {
  const given = data && typeof data.file === 'string' ? data.file.trim().replace(/^"(.*)"$/, '$1') : ''
  if (given && OPEN_EXT.test(given)) return path.resolve(given)
  return fileFromArgv(argv)
}

const startupFile = fileFromArgv(process.argv)
const gotLock = app.requestSingleInstanceLock({ file: startupFile })
if (!gotLock) app.quit()

let windowSeq = 0

app.on('second-instance', (_event, argv, _cwd, data) => {
  createWindow(fileFromLaunch(argv, data))
})

const TASK_ICONS = {
  home: 'icon.ico',
  word: 'word.ico',
  sheet: 'excel.ico',
  slide: 'ppt.ico',
}

function taskIconPath(file) {
  const packed = path.join(process.resourcesPath, 'icons', file)
  const dev = path.join(__dirname, '..', 'build', file)
  if (fsSync.existsSync(packed)) return packed
  if (fsSync.existsSync(dev)) return dev
  return ''
}

function kindFromPath(filePath) {
  const ext = path.extname(filePath || '').toLowerCase()
  if (ext === '.doc' || ext === '.docx') return 'word'
  if (ext === '.xls' || ext === '.xlsx' || ext === '.csv') return 'sheet'
  if (ext === '.ppt' || ext === '.pptx') return 'slide'
  return 'home'
}

function applyTaskIcon(win, kind, filePath) {
  if (!win || win.isDestroyed()) return
  const icon = taskIconPath(TASK_ICONS[kind] || TASK_ICONS.home)
  const opened = typeof filePath === 'string' && path.isAbsolute(filePath) ? filePath : ''
  win.setTitle(opened ? `${path.basename(opened)} - 优雅草 Lito` : '优雅草 Lito')
  if (process.platform === 'win32' && win.litoAppId) {
    const details = {
      appId: win.litoAppId,
      appIconIndex: 0,
      relaunchDisplayName: '优雅草 Lito',
      relaunchCommand: opened ? `"${process.execPath}" "${opened}"` : `"${process.execPath}"`,
    }
    if (icon) details.appIconPath = icon
    try {
      win.setAppDetails(details)
    } catch {
      // Older Windows builds can ignore a live taskbar icon change.
    }
  }
  if (!icon) return
  try {
    const image = nativeImage.createFromPath(icon)
    if (!image.isEmpty()) win.setIcon(image)
  } catch {
    // A missing or unreadable icon should not stop the window.
  }
}

function createWindow(filePath = '', blank = '') {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 860,
    minHeight: 560,
    show: false,
    title: '优雅草 Lito',
    icon: taskIconPath('icon.ico') || undefined,
    backgroundColor: '#f3efe6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  windowSeq += 1
  win.litoAppId = `com.youyacao.lito.w${windowSeq}`
  win.litoFile = typeof filePath === 'string' ? filePath : ''
  win.litoBlank = blank === 'word' || blank === 'sheet' || blank === 'slide' ? blank : ''
  win.litoAllowClose = false
  win.litoCloseArmed = false
  win.removeMenu()
  const initialKind = () => win.litoBlank || kindFromPath(win.litoFile)
  applyTaskIcon(win, initialKind(), win.litoFile)
  win.once('ready-to-show', () => {
    applyTaskIcon(win, initialKind(), win.litoFile)
    win.show()
  })
  win.on('close', (event) => {
    if (win.litoAllowClose || !win.litoCloseArmed || win.isDestroyed()) return
    event.preventDefault()
    if (!win.webContents.isDestroyed()) win.webContents.send('lito:ask-close')
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file:')) return
    event.preventDefault()
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
  })
  win.loadFile(path.join(__dirname, '../dist/index.html'))
  return win
}

function windowOf(event) {
  return BrowserWindow.fromWebContents(event.sender)
}

function showOpen(win, options) {
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

function showSave(win, options) {
  return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)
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

function openDialogOptions(kind) {
  const filters =
    kind === 'word'
      ? [OPEN_FILTERS[1]]
      : kind === 'sheet'
        ? [OPEN_FILTERS[2]]
        : kind === 'slide'
          ? [OPEN_FILTERS[3]]
          : [OPEN_FILTERS[0]]
  const titles = { word: '打开 Word', sheet: '打开 Excel', slide: '打开 PPT' }
  return {
    title: titles[kind] || '打开文件',
    properties: ['openFile', 'multiSelections'],
    filters,
  }
}

ipcMain.handle('lito:open', async (event, kind) => {
  const win = windowOf(event)
  const result = await showOpen(win, openDialogOptions(kind))
  if (result.canceled || !result.filePaths[0]) return null
  return readPath(result.filePaths[0])
})

ipcMain.handle('lito:pick-paths', async (event, kind) => {
  const win = windowOf(event)
  const result = await showOpen(win, openDialogOptions(kind))
  if (result.canceled) return []
  return result.filePaths
})

ipcMain.handle('lito:open-path-window', (_event, filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return false
  createWindow(filePath)
  return true
})

ipcMain.handle('lito:open-blank-window', (_event, kind) => {
  createWindow('', kind)
  return true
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

ipcMain.handle('lito:save', async (event, payload) => {
  const ext = String(payload?.ext || '').toLowerCase()
  const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext
  if (!cleanExt) throw new Error('没有确定要保存的格式。')
  let target = ''
  const given = typeof payload?.path === 'string' ? payload.path : ''
  const canOverwrite = !payload?.forcePicker && path.isAbsolute(given) && given.toLowerCase().endsWith(`.${cleanExt}`)
  if (canOverwrite) target = given
  if (!target) {
    const result = await showSave(windowOf(event), {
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
  const ext = path.extname(filePath).toLowerCase()
  const slide = ext === '.ppt' || ext === '.pptx'
  const sheet = ext === '.xls' || ext === '.xlsx' || ext === '.csv'
  const limit = slide || sheet ? 2 * 1024 * 1024 * 1024 : 80 * 1024 * 1024
  if (data.length > limit) {
    const message = slide ? '这份演示文稿超过 2GB，这一版先不打开。' : sheet ? '这份表格超过 2GB，这一版先不打开。' : '文件超过 80MB，这一版先不打开。'
    throw new Error(message)
  }
  return fileResult(filePath, data)
}

ipcMain.handle('lito:cache-info', () => ({
  cacheDir: usableDir(readAppSettings().cacheDir),
  activeDir: app.getPath('sessionData'),
  defaultDir: defaultSessionDir,
}))

ipcMain.handle('lito:set-cache-dir', async (_event, dir) => {
  const settings = readAppSettings()
  const next = typeof dir === 'string' ? dir.trim() : ''
  if (!next) {
    delete settings.cacheDir
    writeAppSettings(settings)
    return { cacheDir: '', activeDir: app.getPath('sessionData'), defaultDir: defaultSessionDir }
  }
  const target = usableDir(next)
  if (!target) throw new Error('请选择一个完整的文件夹路径。')
  if (fsSync.existsSync(target) && !fsSync.statSync(target).isDirectory()) {
    throw new Error('这个路径是文件，请选择文件夹。')
  }
  try {
    fsSync.mkdirSync(target, { recursive: true })
  } catch {
    throw new Error('这个文件夹无法创建，请换一个路径。')
  }
  settings.cacheDir = target
  writeAppSettings(settings)
  return { cacheDir: target, activeDir: app.getPath('sessionData'), defaultDir: defaultSessionDir }
})

ipcMain.handle('lito:pick-directory', async (event) => {
  const result = await showOpen(windowOf(event), {
    title: '选择缓存文件夹',
    properties: ['openDirectory', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths[0]) return null
  return result.filePaths[0]
})

ipcMain.handle('lito:relaunch', () => {
  app.relaunch()
  app.exit(0)
})

ipcMain.handle('lito:set-task-icon', (event, kind, filePath) => {
  applyTaskIcon(windowOf(event), kind, filePath)
})

ipcMain.handle('lito:take-launch-file', (event) => {
  const win = windowOf(event)
  const file = win && typeof win.litoFile === 'string' ? win.litoFile : ''
  if (win) win.litoFile = ''
  return file || null
})

ipcMain.handle('lito:take-blank', (event) => {
  const win = windowOf(event)
  const kind = win && typeof win.litoBlank === 'string' ? win.litoBlank : ''
  if (win) win.litoBlank = ''
  return kind || null
})

ipcMain.on('lito:arm-close', (event) => {
  const win = windowOf(event)
  if (win) win.litoCloseArmed = true
})

ipcMain.on('lito:finish-close', (event) => {
  const win = windowOf(event)
  if (!win || win.isDestroyed()) return
  win.litoAllowClose = true
  win.close()
})

app.whenReady().then(() => {
  if (!gotLock) return
  createWindow(startupFile)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
