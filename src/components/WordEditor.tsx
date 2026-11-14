import { useLayoutEffect, useRef, useState, type ClipboardEvent, type MutableRefObject, type ReactNode } from 'react'
import type { EditorApi } from '../types'
import { htmlToDocx, sanitizeHtml } from '../lib/word'

export function WordEditor({
  initialHtml,
  apiRef,
  onDirty,
}: {
  initialHtml: string
  apiRef: MutableRefObject<EditorApi>
  onDirty: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)

  const refreshCount = () => {
    const text = rootRef.current?.innerText ?? ''
    setCount(text.replace(/\s/g, '').length)
  }

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    el.innerHTML = initialHtml
    refreshCount()
  }, [initialHtml])

  apiRef.current = {
    getBlob: (filename) => htmlToDocx(rootRef.current?.innerHTML || '<p></p>', filename),
  }

  const mark = () => {
    onDirty()
    refreshCount()
  }

  const command = (name: string, value?: string) => {
    rootRef.current?.focus()
    document.execCommand('styleWithCSS', false, 'false')
    document.execCommand(name, false, value)
    mark()
  }

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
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
  }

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
        <Tool label="标题" onClick={() => command('formatBlock', 'H1')}>
          标题
        </Tool>
        <Tool label="小标题" onClick={() => command('formatBlock', 'H2')}>
          小标题
        </Tool>
        <Tool label="正文" onClick={() => command('formatBlock', 'P')}>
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
        <span className="grow" />
        <Tool label="打印" onClick={() => window.print()}>
          打印
        </Tool>
      </div>
      <div className="word-scroll">
        <div
          ref={rootRef}
          className="page"
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label="文档正文"
          spellCheck
          suppressContentEditableWarning
          onInput={mark}
          onPaste={onPaste}
        />
      </div>
      <footer className="status">
        <span>{count} 字</span>
        <span>保存会保留标题、段落、加粗、列表和表格</span>
      </footer>
    </div>
  )
}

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
