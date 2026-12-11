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

import { memo, useCallback, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import { BrandBar } from './BrandBar'
import { FindBar } from './FindBar'
import { useCommand } from '../lib/commands'
import { downloadBlob } from '../lib/download'
import { replaceLiteral } from '../lib/find'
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
  const pageReady = useRef(false)
  const findAt = useRef(-1)
  const [count, setCount] = useState(0)
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [findFocus, setFindFocus] = useState<'query' | 'replace'>('query')
  const [findTick, setFindTick] = useState(0)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [findNote, setFindNote] = useState('')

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

  const openFind = (field: 'query' | 'replace') => {
    setFindFocus(field)
    setFindOpen(true)
    setFindTick((tick) => tick + 1)
  }
  useCommand('find', () => openFind('query'))
  useCommand('replace', () => openFind('replace'))
  useCommand('undo', () => command('undo'))
  useCommand('redo', () => command('redo'))
  useCommand('bold', () => command('bold'))
  useCommand('italic', () => command('italic'))
  useCommand('underline', () => command('underline'))
  useCommand('selectAll', () => command('selectAll'))

  const onFindKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      findNext()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setFindOpen(false)
    }
  }

  const findNext = () => {
    const root = rootRef.current
    if (!root || !query) {
      setFindNote(query ? '没有找到' : '请输入要查找的内容')
      return
    }
    const found = textMatches(root, query)
    if (!found.length) {
      findAt.current = -1
      setFindNote('没有找到')
      return
    }
    findAt.current = (findAt.current + 1) % found.length
    selectMatch(found[findAt.current])
    setFindNote(`第 ${findAt.current + 1} 处，共 ${found.length} 处`)
  }

  const replaceOne = () => {
    const root = rootRef.current
    if (!root || !query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const found = textMatches(root, query)
    if (!found.length) {
      findAt.current = -1
      setFindNote('没有找到')
      return
    }
    const index = findAt.current >= 0 && findAt.current < found.length ? findAt.current : 0
    const range = found[index]
    range.deleteContents()
    range.insertNode(document.createTextNode(replacement))
    mark()
    findAt.current = index - 1
    const rest = textMatches(root, query)
    if (!rest.length) {
      findAt.current = -1
      setFindNote('已替换 1 处')
      return
    }
    findAt.current = index % rest.length
    selectMatch(rest[findAt.current])
    setFindNote(`已替换 1 处，还有 ${rest.length} 处`)
  }

  const replaceAll = () => {
    const root = rootRef.current
    if (!root || !query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const nodes: Text[] = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let node = walker.nextNode()
    while (node) {
      nodes.push(node as Text)
      node = walker.nextNode()
    }
    let count = 0
    for (const text of nodes) {
      const result = replaceLiteral(text.data, query, replacement)
      if (!result.count) continue
      text.data = result.value
      count += result.count
    }
    findAt.current = -1
    if (count) mark()
    setFindNote(count ? `已替换 ${count} 处` : '没有找到')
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
        <Tool label="左对齐" onClick={() => command('justifyLeft')}>
          左对齐
        </Tool>
        <Tool label="居中" onClick={() => command('justifyCenter')}>
          居中
        </Tool>
        <Tool label="右对齐" onClick={() => command('justifyRight')}>
          右对齐
        </Tool>
        <Tool label="两端对齐" onClick={() => command('justifyFull')}>
          两端对齐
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
        <Tool label="查找和替换" onClick={() => (findOpen ? setFindOpen(false) : openFind('query'))}>
          查找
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
      {findOpen && (
        <FindBar
          query={query}
          replacement={replacement}
          note={findNote}
          focusField={findFocus}
          focusTick={findTick}
          onQuery={(value) => {
            findAt.current = -1
            setQuery(value)
          }}
          onReplacement={setReplacement}
          onQueryKeyDown={onFindKey}
          onClose={() => setFindOpen(false)}
        >
          <button type="button" className="tool" onClick={findNext}>
            查找下一个
          </button>
          <button type="button" className="tool" onClick={replaceOne}>
            替换
          </button>
          <button type="button" className="tool" onClick={replaceAll}>
            全部替换
          </button>
        </FindBar>
      )}
      <div className="word-scroll">
        <WordPage
          initialHtml={initialHtml}
          pageRef={rootRef}
          onInput={() => {
            if (!pageReady.current) return
            onSurfaceInput()
          }}
          onPaste={onPaste}
          onReady={() => {
            refreshCount()
            requestAnimationFrame(() => {
              pageReady.current = true
            })
          }}
        />
      </div>
      <footer className="status">
        <span>{count} 字</span>
        <span>可以设置左对齐、居中、右对齐和两端对齐，保存后仍然保留</span>
      </footer>
      <BrandBar />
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

function textMatches(root: HTMLElement, query: string): Range[] {
  const needle = query.toLowerCase()
  const ranges: Range[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    const text = node.textContent ?? ''
    const lower = text.toLowerCase()
    let from = 0
    while (from < lower.length) {
      const at = lower.indexOf(needle, from)
      if (at < 0) break
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + query.length)
      ranges.push(range)
      from = at + query.length
    }
    node = walker.nextNode()
  }
  return ranges
}

function selectMatch(range: Range) {
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
  const node = range.startContainer
  const target = node instanceof Element ? node : node.parentElement
  target?.scrollIntoView({ block: 'center', inline: 'nearest' })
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
