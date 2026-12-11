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

import { useCallback, useEffect, useRef, useState } from 'react'
import { Home } from './components/Home'
import { PptEditor } from './components/PptEditor'
import { SheetEditor } from './components/SheetEditor'
import { TopBar } from './components/TopBar'
import { WordEditor } from './components/WordEditor'
import { forgetDesktop, listDesktopRecent, rememberDesktop } from './lib/desktop'
import { Settings } from './components/Settings'
import { runCommand } from './lib/commands'
import { createSheet, createSlide, createWord, openArrayBuffer } from './lib/files'
import { actionForEvent, isShortcutCapture, loadShortcuts, subscribeShortcuts } from './lib/shortcuts'
import { encryptXlsx, WorkbookPasswordError } from './lib/office-crypto'
import { KIND_META, ensureExt, type Kind } from './lib/kind'
import { fileFromRecent, forget, listRecent, remember, type RecentItem } from './lib/recent'
import { isAbort, saveBlob } from './lib/save'
import type { EditorApi, OpenDoc } from './types'

const PICK_TYPES: Record<Kind | 'all', { description: string; accept: Record<string, string[]>; acceptAttr: string }> = {
  all: {
    description: '办公文件',
    accept: {
      [KIND_META.word.mime]: ['.docx', '.doc'],
      'application/msword': ['.doc'],
      [KIND_META.sheet.mime]: ['.xlsx', '.xls'],
      'text/csv': ['.csv'],
      [KIND_META.slide.mime]: ['.pptx', '.ppt'],
    },
    acceptAttr: '.doc,.docx,.xlsx,.xls,.csv,.ppt,.pptx',
  },
  word: {
    description: 'Word 文档',
    accept: {
      [KIND_META.word.mime]: ['.docx'],
      'application/msword': ['.doc'],
    },
    acceptAttr: '.doc,.docx',
  },
  sheet: {
    description: 'Excel 表格',
    accept: {
      [KIND_META.sheet.mime]: ['.xlsx', '.xls'],
      'text/csv': ['.csv'],
    },
    acceptAttr: '.xlsx,.xls,.csv',
  },
  slide: {
    description: 'PowerPoint 演示文稿',
    accept: { [KIND_META.slide.mime]: ['.pptx', '.ppt'] },
    acceptAttr: '.pptx,.ppt',
  },
}

export function App() {
  const [doc, setDoc] = useState<OpenDoc | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [leave, setLeave] = useState<(() => void) | null>(null)
  const [dragging, setDragging] = useState(false)
const [lockedFile, setLockedFile] = useState<PendingOpen | null>(null)
  const [recents, setRecents] = useState<RecentItem[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcuts, setShortcuts] = useState(loadShortcuts)
  const [canRemember, setCanRemember] = useState(
    () => typeof window.litoDesktop !== 'undefined' || typeof window.showOpenFilePicker === 'function',
  )
  const apiRef = useRef<EditorApi>({ getBlob: async () => new Blob() })
  const docRef = useRef(doc)
  const busyRef = useRef(busy)
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const openRef = useRef<() => void>(() => {})
  const saveRef = useRef<(forcePicker: boolean) => void>(() => {})

  docRef.current = doc
  busyRef.current = busy

  const refreshRecents = useCallback(() => {
    if (window.litoDesktop) {
      setCanRemember(true)
      setRecents(listDesktopRecent())
      return
    }
    if (!window.showOpenFilePicker) return
    listRecent().then(setRecents).catch(() => setCanRemember(false))
  }, [])

  useEffect(() => {
    refreshRecents()
  }, [refreshRecents])

  useEffect(() => {
    const desktop = window.litoDesktop
    if (!desktop) return
    const pull = () => {
      void desktop.takeLaunchFile().then((filePath) => {
        if (!filePath) return
        void desktop.readFile(filePath).then((picked) => {
          if (!picked) {
            setError('没有找到这个文件，可能已经移动或删除。')
            return
          }
          const file = new File([picked.bytes], picked.name)
          confirmIfDirty(() => {
            void openFile(file, { desktopPath: picked.path })
          })
        })
      })
    }
    pull()
    return desktop.onOpenPath(pull)
  }, [])

  useEffect(() => {
    void window.litoDesktop?.setTaskIcon(doc?.kind ?? 'home', doc?.desktopPath || '')
  }, [doc?.kind, doc?.desktopPath, doc?.name])

  useEffect(() => {
    const desktop = window.litoDesktop
    if (!desktop?.takeBlank) return
    void desktop.takeBlank().then((kind) => {
      if (!kind || docRef.current) return
      if (kind === 'sheet') setDoc(createSheet())
      else if (kind === 'slide') {
        setBusy('正在准备演示文稿…')
        void createSlide()
          .then(setDoc)
          .catch((err) => setError(messageOf(err)))
          .finally(() => setBusy(null))
      } else setDoc(createWord())
    })
  }, [])

  useEffect(() => {
    const desktop = window.litoDesktop
    if (!desktop?.onAskClose || !desktop.finishClose) return
    desktop.armClose()
    return desktop.onAskClose(() => {
      if (!docRef.current?.dirty) {
        desktop.finishClose()
        return
      }
      setLeave(() => () => desktop.finishClose())
    })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    return subscribeShortcuts(() => setShortcuts(loadShortcuts()))
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (busyRef.current || isShortcutCapture()) return
      const action = actionForEvent(event)
      if (!action) return
      if (action === 'open') {
        event.preventDefault()
        event.stopPropagation()
        openRef.current()
        return
      }
      if (action === 'new') {
        event.preventDefault()
        event.stopPropagation()
        const kind = docRef.current?.kind
        if (kind && spawnBlank(kind)) return
        confirmIfDirty(() => {
          if (kind === 'sheet') setDoc(createSheet())
          else if (kind === 'slide') {
            setBusy('正在准备演示文稿…')
            void createSlide()
              .then(setDoc)
              .catch((err) => setError(messageOf(err)))
              .finally(() => setBusy(null))
          } else setDoc(createWord())
        })
        return
      }
      if ((action === 'save' || action === 'saveAs') && docRef.current) {
        event.preventDefault()
        event.stopPropagation()
        saveRef.current(action === 'saveAs')
        return
      }
      if (action === 'print') {
        event.preventDefault()
        event.stopPropagation()
        window.print()
        return
      }
      if (runCommand(action)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const onUnload = (event: BeforeUnloadEvent) => {
      if (window.litoDesktop) return
      if (!docRef.current?.dirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  const markDirty = useCallback(() => {
    setDoc((current) => (current && !current.dirty ? { ...current, dirty: true } : current))
  }, [])

  function confirmIfDirty(action: () => void) {
    if (!docRef.current?.dirty) {
      action()
      return
    }
    setLeave(() => action)
  }

  async function openFile(
    file: File,
    source?: { handle?: FileSystemFileHandle; desktopPath?: string },
    password?: string,
  ) {
    setBusy('正在打开…')
    try {
      const next = await openArrayBuffer(file.name, await file.arrayBuffer(), source?.handle, password)
      if (source?.desktopPath) next.desktopPath = source.desktopPath
      setDoc(next)
      setLockedFile(null)
      if (source?.handle) {
        await remember(source.handle, next.kind).catch(() => {})
        refreshRecents()
      } else if (source?.desktopPath) {
        rememberDesktop(source.desktopPath, file.name, next.kind)
        refreshRecents()
      }
    } catch (err) {
      if (err instanceof WorkbookPasswordError) {
        setLockedFile({
          file,
          source,
          message: err.kind === 'incorrect' ? err.message : undefined,
        })
        return
      }
      setLockedFile(null)
      setError(messageOf(err))
    } finally {
      setBusy(null)
    }
  }

  function spawnBlank(kind: Kind) {
    if (!docRef.current || !window.litoDesktop?.openBlank) return false
    void window.litoDesktop.openBlank(kind)
    return true
  }

  async function openPaths(paths: string[]) {
    const desktop = window.litoDesktop
    if (!desktop?.openPath) return
    const list = paths.filter((item) => item)
    if (!list.length) return
    if (docRef.current) {
      for (const filePath of list) await desktop.openPath(filePath)
      return
    }
    const [first, ...rest] = list
    const picked = await desktop.readFile(first)
    if (!picked) setError('没有找到这个文件，可能已经移动或删除。')
    else {
      const file = new File([picked.bytes], picked.name)
      await openFile(file, { desktopPath: picked.path })
    }
    for (const filePath of rest) await desktop.openPath(filePath)
  }

  async function pickOpen(kind: Kind | 'all' = 'all') {
    if (busyRef.current) return
    if (window.litoDesktop?.pickPaths) {
      try {
        await openPaths(await window.litoDesktop.pickPaths(kind))
      } catch (err) {
        setError(messageOf(err))
      }
      return
    }
    if (window.litoDesktop) {
      try {
        const picked = await window.litoDesktop.pickOpen(kind)
        if (!picked) return
        const file = new File([picked.bytes], picked.name)
        confirmIfDirty(() => {
          void openFile(file, { desktopPath: picked.path })
        })
      } catch (err) {
        setError(messageOf(err))
      }
      return
    }
    const spec = PICK_TYPES[kind]
    if (window.showOpenFilePicker) {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [{ description: spec.description, accept: spec.accept }],
        })
        if (!handle) return
        const file = await handle.getFile()
        confirmIfDirty(() => {
          void openFile(file, { handle })
        })
      } catch (err) {
        if (!isAbort(err)) setError(messageOf(err))
      }
      return
    }
    if (inputRef.current) {
      inputRef.current.accept = spec.acceptAttr
      inputRef.current.click()
    }
  }

  async function save(forcePicker: boolean) {
    const current = docRef.current
    if (!current || busyRef.current) return
    setBusy('正在保存…')
    try {
      let blob = await apiRef.current.getBlob(current.name)
      if (current.kind === 'sheet' && current.sheetPassword != null) {
        const locked = encryptXlsx(await blob.arrayBuffer(), current.sheetPassword)
        blob = new Blob([locked], { type: blob.type })
      }
      if (window.litoDesktop) {
        const ext = KIND_META[current.kind].ext
        const saved = await window.litoDesktop.saveFile({
          bytes: await blob.arrayBuffer(),
          name: ensureExt(current.name, ext),
          path: current.desktopPath,
          forcePicker,
          ext,
        })
        if (!saved) return
        setDoc((item) =>
          item && item.id === current.id ? { ...item, name: saved.name, desktopPath: saved.path, dirty: false } : item,
        )
        rememberDesktop(saved.path, saved.name, current.kind)
        refreshRecents()
        setToast(`已保存 ${saved.name}`)
        return
      }
      const result = await saveBlob({
        blob,
        name: current.name,
        kind: current.kind,
        handle: current.handle,
        forcePicker,
      })
      setDoc((item) =>
        item && item.id === current.id
          ? { ...item, name: result.name, handle: result.handle ?? item.handle, dirty: false }
          : item,
      )
      if (result.handle) {
        await remember(result.handle, current.kind).catch(() => {})
        refreshRecents()
      }
      setToast(result.via === 'download' ? `已下载 ${result.name}` : `已保存 ${result.name}`)
    } catch (err) {
      if (!isAbort(err)) setError(messageOf(err))
    } finally {
      setBusy(null)
    }
  }

  openRef.current = () => {
    void pickOpen()
  }
  saveRef.current = (forcePicker) => {
    void save(forcePicker)
  }

  function openRecent(item: RecentItem) {
    void (async () => {
      if (item.path && window.litoDesktop) {
        if (docRef.current && window.litoDesktop.openPath) {
          await window.litoDesktop.openPath(item.path)
          return
        }
        const picked = await window.litoDesktop.readFile(item.path)
        if (!picked) {
          setError('没有找到这个文件，可能已经移动或删除。')
          return
        }
        const file = new File([picked.bytes], picked.name)
        confirmIfDirty(() => {
          void openFile(file, { desktopPath: picked.path })
        })
        return
      }
      const file = await fileFromRecent(item)
      if (!file) {
        setError('没有权限读取这个文件，或文件已经移动。')
        return
      }
      confirmIfDirty(() => {
        void openFile(file, { handle: item.handle })
      })
    })().catch((err) => setError(messageOf(err)))
  }

  return (
    <div
      className={dragging ? 'app dragging' : 'app'}
      onDragEnter={(event) => {
        if (!hasFiles(event.dataTransfer)) return
        event.preventDefault()
        dragDepth.current += 1
        setDragging(true)
      }}
      onDragOver={(event) => {
        if (!hasFiles(event.dataTransfer)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDragging(false)
      }}
      onDrop={(event) => {
        if (!hasFiles(event.dataTransfer)) return
        event.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        const files = [...event.dataTransfer.files]
        const file = files[0]
        if (!file) return
        const paths = window.litoDesktop
          ? files.map((item) => window.litoDesktop?.pathForFile(item) || '').filter((item) => item)
          : []
        if (paths.length) {
          void openPaths(paths)
          return
        }
        confirmIfDirty(() => {
          void openFile(file)
        })
      }}
    >
      {doc ? (
        <>
          <TopBar
            name={doc.name}
            dirty={doc.dirty}
            kind={doc.kind}
            saveLabel={shortcuts.save}
            saveAsLabel={shortcuts.saveAs}
            onBack={() => confirmIfDirty(() => setDoc(null))}
            onSettings={() => setSettingsOpen(true)}
            onSave={() => {
              void save(false)
            }}
            onSaveAs={() => {
              void save(true)
            }}
          />
          {doc.kind === 'word' && (
            <WordEditor
              key={doc.id}
              name={doc.name}
              initialHtml={doc.wordHtml ?? '<p><br></p>'}
              apiRef={apiRef}
              onDirty={markDirty}
              onError={setError}
            />
          )}
          {doc.kind === 'sheet' && (
            <SheetEditor
              key={doc.id}
              initial={doc.sheets ?? []}
              locked={Boolean(doc.sheetPassword)}
              apiRef={apiRef}
              onDirty={markDirty}
            />
          )}
          {doc.kind === 'slide' && doc.deck && doc.slideBuffer && (
            <PptEditor
              key={doc.id}
              name={doc.name}
              initialBuffer={doc.slideBuffer}
              initialDeck={doc.deck}
              apiRef={apiRef}
              onDirty={markDirty}
              onError={setError}
            />
          )}
        </>
      ) : (
        <Home
          dragging={dragging}
          recents={recents}
          canRemember={canRemember}
          onOpenWord={() => {
            void pickOpen('word')
          }}
          onOpenSheet={() => {
            void pickOpen('sheet')
          }}
          onOpenSlide={() => {
            void pickOpen('slide')
          }}
          onNewWord={() => {
            if (spawnBlank('word')) return
            setDoc(createWord())
          }}
          onNewSheet={() => {
            if (spawnBlank('sheet')) return
            setDoc(createSheet())
          }}
          onNewSlide={() => {
            if (spawnBlank('slide')) return
            confirmIfDirty(() => {
              void (async () => {
                setBusy('正在准备演示文稿…')
                try {
                  setDoc(await createSlide())
                } catch (err) {
                  setError(messageOf(err))
                } finally {
                  setBusy(null)
                }
              })()
            })
          }}
          onOpenRecent={openRecent}
          onSettings={() => setSettingsOpen(true)}
          onForget={(id) => {
            if (window.litoDesktop) {
              forgetDesktop(id)
              refreshRecents()
              return
            }
            void forget(id).then(refreshRecents).catch((err) => setError(messageOf(err)))
          }}
        />
      )}
      <input
        ref={inputRef}
        className="file-input"
        type="file"
        accept=".doc,.docx,.xlsx,.xls,.csv,.ppt,.pptx"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          confirmIfDirty(() => {
            void openFile(file)
          })
        }}
      />
      {dragging && <div className="dropmask">松开即可打开</div>}
      {busy && <div className="busy">{busy}</div>}
      {toast && <div className="toast">{toast}</div>}
      {error && (
        <div className="modal-back" role="alertdialog" aria-modal="true" aria-label="提示">
          <div className="modal">
            <h2>打不开</h2>
            <p>{error}</p>
            <div className="modal-actions">
              <button type="button" className="primary" onClick={() => setError(null)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}
      {lockedFile && (
        <PasswordDialog
          key={`${lockedFile.file.name}-${lockedFile.file.size}-${lockedFile.file.lastModified}`}
          message={lockedFile.message}
          onCancel={() => setLockedFile(null)}
          onSubmit={(password) => {
            void openFile(lockedFile.file, lockedFile.source, password)
          }}
        />
      )}
      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
      {leave && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="未保存的修改">
          <div className="modal">
            <h2>放弃未保存的修改？</h2>
            <p>当前文件还有没有保存的内容。离开后，这些修改不会保留。</p>
            <div className="modal-actions">
              <button type="button" className="ghost" onClick={() => setLeave(null)}>
                继续编辑
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  const action = leave
                  setLeave(null)
                  action()
                }}
              >
                放弃修改
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function hasFiles(data: DataTransfer | null) {
  return !!data && [...data.types].includes('Files')
}

function PasswordDialog({
  message,
  onCancel,
  onSubmit,
}: {
  message?: string
  onCancel: () => void
  onSubmit: (password: string) => void
}) {
  const [value, setValue] = useState('')
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="输入密码">
      <form
        className="modal"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit(value)
        }}
      >
        <h2>输入密码</h2>
        <p>这个表格已加密。输入打开密码后才能查看和编辑。</p>
        {message ? <p className="warn">{message}</p> : null}
        <input
          className="secret"
          type="password"
          autoFocus
          value={value}
          aria-label="密码"
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>
            取消
          </button>
          <button type="submit" className="primary">
            打开
          </button>
        </div>
      </form>
    </div>
  )
}

type PendingOpen = {
  file: File
  source?: { handle?: FileSystemFileHandle; desktopPath?: string }
  message?: string
}

function messageOf(err: unknown) {
  return err instanceof Error && err.message ? err.message : '没有完成这次操作。'
}
