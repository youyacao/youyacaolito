import { memo, useCallback, useLayoutEffect, useRef, useState, type ClipboardEvent, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import { downloadBlob } from '../lib/download'
import { pageToPdf, pageToPng } from '../lib/word-export'
import type { EditorApi } from '../types'
import { htmlToDocx, sanitizeHtml } from '../lib/word'

export function WordEditor({
  name,
  initialHtml,
  apiRef,
  onDirty,
  onError,
}: {
  name: string
  initialHtml: string
  apiRef: MutableRefObject<EditorApi>
  onDirty: () => void
  onError: (message: string) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null)

  const refreshCount = useCallback(() => {
    const text = rootRef.current?.innerText ?? ''
    setCount(text.replace(/\s/g, '').length)
  }, [])

  const onSurfaceInput = useCallback(() => {
    onDirty()
    refreshCount()
  }, [onDirty, refreshCount])

  apiRef.current = {
    getBlob: (filename) => htmlToDocx(rootRef.current?.innerHTML || '<p></p>', filename),
  }

  const mark = onSurfaceInput

  const exportPage = async (kind: 'png' | 'pdf') => {
    const page = rootRef.current
    if (!page || exporting) return
    setExporting(kind)
    try {
      const blob = kind === 'png' ? await pageToPng(page) : await pageToPdf(page)
      const base = name.replace(/\.(docx|doc)$/i, '') || '文档'
      downloadBlob(blob, `${base}.${kind}`)
    } catch (err) {
      onError(err instanceof Error && err.message ? err.message : '导出没有完成，请再试一次。')
    } finally {
      setExporting(null)
    }
  }

  const command = (name: string, value?: string) => {
    rootRef.current?.focus()
    document.execCommand('styleWithCSS', false, 'false')
    document.execCommand(name, false, value)
    mark()
  }

  const onPaste = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    const file = event.clipboardData.files?.[0]
    if (file && file.type.startsWith('image/')) {
      event.preventDefault()
      const reader = new FileReader()
      reader.onload = () => {
        document.execCommand('insertHTML', false, `<img src="${String(reader.result)}" alt="">`)
        mark()
      }
      reader.readAsDataURL(file)
      return
    }
    const html = event.clipboardData.getData('text/html')
    const text = event.clipboardData.getData('text/plain')
    if (!html && !text) return
    event.preventDefault()
    const safe = html
      ? sanitizeHtml(html)
      : text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
    document.execCommand('insertHTML', false, safe)
    mark()
  }, [mark])

  return (
    <div className="editor word-editor">
      <div className="toolbar" role="toolbar" aria-label="文字格式">
        <Tool label="粗体" onClick={() => command('bold')}>
          <b>B</b>
        </Tool>
        <Tool label="斜体" onClick={() => command('italic')}>
          <i>I</i>
        </Tool>
        <Tool label="下划线" onClick={() => command('underline')}>
          <u>U</u>
        </Tool>
        <span className="sep" />
        <Tool label="标题" onClick={() => command('formatBlock', '<h1>')}>
          标题
        </Tool>
        <Tool label="小标题" onClick={() => command('formatBlock', '<h2>')}>
          小标题
        </Tool>
        <Tool label="正文" onClick={() => command('formatBlock', '<p>')}>
          正文
        </Tool>
        <span className="sep" />
        <Tool label="项目符号" onClick={() => command('insertUnorderedList')}>
          列表
        </Tool>
        <Tool label="编号" onClick={() => command('insertOrderedList')}>
          编号
        </Tool>
        <Tool label="清除格式" onClick={() => command('removeFormat')}>
          清除格式
        </Tool>
        <span className="sep" />
        <Tool label="撤销" onClick={() => command('undo')}>
          撤销
        </Tool>
        <Tool label="重做" onClick={() => command('redo')}>
          重做
        </Tool>
        <span className="sep" />
        <Tool label="导出 PNG" onClick={() => void exportPage('png')}>
          {exporting === 'png' ? '导出中…' : '导出 PNG'}
        </Tool>
        <Tool label="导出 PDF" onClick={() => void exportPage('pdf')}>
          {exporting === 'pdf' ? '导出中…' : '导出 PDF'}
        </Tool>
        <span className="grow" />
        <Tool label="打印" onClick={() => window.print()}>
          打印
        </Tool>
      </div>
      <div className="word-scroll">
        <WordPage initialHtml={initialHtml} pageRef={rootRef} onInput={onSurfaceInput} onPaste={onPaste} onReady={refreshCount} />
      </div>
      <footer className="status">
        <span>{count} 字</span>
        <span>标题、对齐和字号会按原文显示，也可以导出 PNG 或 PDF</span>
      </footer>
    </div>
  )
}

const WordPage = memo(function WordPage({
  initialHtml,
  pageRef,
  onInput,
  onPaste,
  onReady,
}: {
  initialHtml: string
  pageRef: RefObject<HTMLDivElement | null>
  onInput: () => void
  onPaste: (event: ClipboardEvent<HTMLDivElement>) => void
  onReady: () => void
}) {
  useLayoutEffect(() => {
    const el = pageRef.current
    if (!el) return
    el.innerHTML = initialHtml
    el.focus()
    onReady()
  }, [initialHtml, onReady, pageRef])

  return (
    <div
      ref={pageRef}
      className="page"
      contentEditable
      role="textbox"
      aria-multiline="true"
      aria-label="文档正文"
      spellCheck
      suppressContentEditableWarning
      onInput={onInput}
      onPaste={onPaste}
    />
  )
})

function Tool({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="tool" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {children}
    </button>
  )
}
