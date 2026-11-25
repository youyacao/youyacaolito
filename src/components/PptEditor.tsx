import { useLayoutEffect, useRef, useState, type MutableRefObject } from 'react'
import { FindBar } from './FindBar'
import { useCommand } from '../lib/commands'
import { replaceLiteral } from '../lib/find'
import { addSlide, addTextBox, deleteSlide, normalizeSlideText, savePpt, setShapeText, type Deck, type ShapeModel } from '../lib/ppt'
import type { EditorApi } from '../types'

type Snap = { buffer: ArrayBuffer; deck: Deck; index: number }

export function PptEditor({
  initialBuffer,
  initialDeck,
  apiRef,
  onDirty,
  onError,
}: {
  initialBuffer: ArrayBuffer
  initialDeck: Deck
  apiRef: MutableRefObject<EditorApi>
  onDirty: () => void
  onError: (message: string) => void
}) {
  const [buffer, setBuffer] = useState(initialBuffer)
  const [deck, setDeck] = useState(initialDeck)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [scale, setScale] = useState(1)
  const [findOpen, setFindOpen] = useState(false)
  const [findFocus, setFindFocus] = useState<'query' | 'replace'>('query')
  const [findTick, setFindTick] = useState(0)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [findNote, setFindNote] = useState('')
  const bufferRef = useRef(buffer)
  const deckRef = useRef(deck)
  const indexRef = useRef(index)
  const undoRef = useRef<Snap[]>([])
  const redoRef = useRef<Snap[]>([])
  const burstRef = useRef<string | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const findAt = useRef(-1)

  bufferRef.current = buffer
  deckRef.current = deck
  indexRef.current = index
  const slide = deck.slides[index] ?? deck.slides[0]

  function snapshot(): Snap {
    return { buffer: bufferRef.current, deck: deckRef.current, index: indexRef.current }
  }

  function pushUndo() {
    undoRef.current = [...undoRef.current, snapshot()].slice(-40)
    redoRef.current = []
  }

  function apply(snap: Snap) {
    bufferRef.current = snap.buffer
    deckRef.current = snap.deck
    indexRef.current = Math.min(snap.index, snap.deck.slides.length - 1)
    setBuffer(snap.buffer)
    setDeck(snap.deck)
    setIndex(indexRef.current)
  }

  function undo() {
    burstRef.current = null
    const snap = undoRef.current.pop()
    if (!snap) return
    redoRef.current.push(snapshot())
    apply(snap)
  }

  function redo() {
    burstRef.current = null
    const snap = redoRef.current.pop()
    if (!snap) return
    undoRef.current.push(snapshot())
    apply(snap)
  }

  function onShapeText(shapeIndex: number, text: string) {
    const slideIndex = indexRef.current
    const current = deckRef.current.slides[slideIndex]
    if (!current) return
    const updated = setShapeText(current, shapeIndex, text)
    if (updated === current) return
    const key = `${slideIndex}:${shapeIndex}`
    if (burstRef.current !== key) {
      pushUndo()
      burstRef.current = key
      onDirty()
    }
    const slides = deckRef.current.slides.slice()
    slides[slideIndex] = updated
    const next = { ...deckRef.current, slides }
    deckRef.current = next
    setDeck(next)
  }

  async function runStructural(work: () => Promise<{ buffer: ArrayBuffer; deck: Deck }>, nextIndex?: (deck: Deck) => number) {
    if (busy) return
    burstRef.current = null
    setBusy(true)
    const before = snapshot()
    try {
      const result = await work()
      undoRef.current = [...undoRef.current, before].slice(-40)
      redoRef.current = []
      const at = nextIndex ? nextIndex(result.deck) : Math.min(indexRef.current, result.deck.slides.length - 1)
      bufferRef.current = result.buffer
      deckRef.current = result.deck
      indexRef.current = at
      setBuffer(result.buffer)
      setDeck(result.deck)
      setIndex(at)
      onDirty()
    } catch (err) {
      onError(err instanceof Error ? err.message : '这一页没有改成。')
    } finally {
      setBusy(false)
    }
  }

  function openFind(field: 'query' | 'replace') {
    setFindFocus(field)
    setFindOpen(true)
    setFindTick((tick) => tick + 1)
  }

  function slideHits(source = deckRef.current) {
    if (!query) return [] as Array<{ slide: number; shape: number; start: number }>
    const needle = query.toLowerCase()
    const hits: Array<{ slide: number; shape: number; start: number }> = []
    source.slides.forEach((item, slideIndex) => {
      item.shapes.forEach((shape, shapeIndex) => {
        const lower = shape.text.toLowerCase()
        let from = 0
        while (from < lower.length) {
          const at = lower.indexOf(needle, from)
          if (at < 0) break
          hits.push({ slide: slideIndex, shape: shapeIndex, start: at })
          from = at + query.length
        }
      })
    })
    return hits
  }

  function showHit(hit: { slide: number; shape: number; start: number }) {
    setIndex(hit.slide)
    window.setTimeout(() => {
      const host = document.querySelector(`[data-shape="${hit.shape}"]`)
      if (!(host instanceof HTMLElement)) return
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
      const node = walker.nextNode()
      if (!node) return
      const range = document.createRange()
      const start = Math.min(hit.start, node.textContent?.length ?? 0)
      const end = Math.min(start + query.length, node.textContent?.length ?? 0)
      range.setStart(node, start)
      range.setEnd(node, end)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      host.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, 40)
  }

  function findNext() {
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const hits = slideHits()
    if (!hits.length) {
      findAt.current = -1
      setFindNote('没有找到')
      return
    }
    findAt.current = (findAt.current + 1) % hits.length
    showHit(hits[findAt.current])
    setFindNote(`第 ${findAt.current + 1} 处，共 ${hits.length} 处`)
  }

  function replaceOne() {
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    const hits = slideHits()
    if (!hits.length) {
      setFindNote('没有找到')
      return
    }
    const index = findAt.current >= 0 && findAt.current < hits.length ? findAt.current : 0
    const hit = hits[index]
    const slide = deckRef.current.slides[hit.slide]
    const shape = slide?.shapes[hit.shape]
    if (!slide || !shape) return
    const nextText = `${shape.text.slice(0, hit.start)}${replacement}${shape.text.slice(hit.start + query.length)}`
    pushUndo()
    const slides = deckRef.current.slides.slice()
    slides[hit.slide] = setShapeText(slide, hit.shape, nextText)
    const next = { ...deckRef.current, slides }
    deckRef.current = next
    setDeck(next)
    onDirty()
    const rest = slideHits(next)
    if (!rest.length) {
      findAt.current = -1
      setFindNote('已替换 1 处')
      return
    }
    findAt.current = index % rest.length
    showHit(rest[findAt.current])
    setFindNote(`已替换 1 处，还有 ${rest.length} 处`)
  }

  function replaceAll() {
    if (!query) {
      setFindNote('请输入要查找的内容')
      return
    }
    let count = 0
    const slides = deckRef.current.slides.map((slide) => {
      let next = slide
      slide.shapes.forEach((shape, shapeIndex) => {
        const result = replaceLiteral(shape.text, query, replacement)
        if (!result.count) return
        next = setShapeText(next, shapeIndex, result.value)
        count += result.count
      })
      return next
    })
    findAt.current = -1
    if (!count) {
      setFindNote('没有找到')
      return
    }
    pushUndo()
    const next = { ...deckRef.current, slides }
    deckRef.current = next
    setDeck(next)
    onDirty()
    setFindNote(`已替换 ${count} 处`)
  }

  useCommand('find', () => openFind('query'))
  useCommand('replace', () => openFind('replace'))
  useCommand('undo', undo)
  useCommand('redo', redo)

  apiRef.current = {
    getBlob: () => savePpt(bufferRef.current, deckRef.current.slides),
  }

  useLayoutEffect(() => {
    const el = frameRef.current
    if (!el) return
    const fit = () => {
      const next = Math.min(1, (el.clientWidth - 64) / deck.width, (el.clientHeight - 64) / deck.height)
      setScale(Number.isFinite(next) && next > 0.05 ? next : 1)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [deck.width, deck.height])

  return (
    <div className="editor ppt-editor">
      <div className="sheet-tools">
        <button type="button" className="tool" disabled={busy} onClick={() => runStructural(() => addSlide(bufferRef.current, deckRef.current.slides), (next) => next.slides.length - 1)}>
          添加幻灯片
        </button>
        <button
          type="button"
          className="tool"
          disabled={busy || deck.slides.length <= 1}
          onClick={() => runStructural(() => deleteSlide(bufferRef.current, deckRef.current.slides, indexRef.current))}
        >
          删除幻灯片
        </button>
        <button type="button" className="tool" disabled={busy} onClick={() => runStructural(() => addTextBox(bufferRef.current, deckRef.current.slides, indexRef.current))}>
          添加文本框
        </button>
        <button type="button" className="tool" onClick={() => (findOpen ? setFindOpen(false) : openFind('query'))}>
          查找
        </button>
        <span className="grow" />
        <span className="quiet">直接点文字即可修改，版式和图片会留下来</span>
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
          onQueryKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              findNext()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setFindOpen(false)
            }
          }}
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
      <div className="ppt-body">
        <aside className="film" aria-label="幻灯片">
          {deck.slides.map((item, itemIndex) => (
            <button
              key={item.path}
              type="button"
              className={itemIndex === index ? 'thumb on' : 'thumb'}
              onClick={() => {
                burstRef.current = null
                setIndex(itemIndex)
              }}
            >
              <small>{itemIndex + 1}</small>
              <span>{previewText(item)}</span>
            </button>
          ))}
        </aside>
        <div className="stage" ref={frameRef}>
          {slide && (
            <div className="slide-scale" style={{ width: deck.width * scale, height: deck.height * scale }}>
              <div
                className="slide"
                style={{ width: deck.width, height: deck.height, background: slide.bg || '#ffffff', transform: `scale(${scale})` }}
              >
                {slide.draws.map((item, drawIndex) => {
                  if (item.kind === 'image') {
                    const image = slide.images[item.index]
                    if (!image?.src) return null
                    return (
                      <img
                        key={`img-${drawIndex}`}
                        className="slide-img"
                        alt=""
                        src={image.src}
                        style={{ left: image.x, top: image.y, width: image.w, height: image.h }}
                      />
                    )
                  }
                  const shape = slide.shapes[item.index]
                  if (!shape) return null
                  return (
                    <ShapeView
                      key={`shape-${item.index}`}
                      shape={shape}
                      shapeIndex={item.index}
                      onChange={(text) => onShapeText(item.index, text)}
                      onBlur={() => {
                        burstRef.current = null
                      }}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      <footer className="status">
        <span>第 {deck.slides.length ? index + 1 : 0} / {deck.slides.length} 页</span>
      </footer>
    </div>
  )
}

function ShapeView({
  shape,
  shapeIndex,
  onChange,
  onBlur,
}: {
  shape: ShapeModel
  shapeIndex: number
  onChange: (text: string) => void
  onBlur: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (normalizeSlideText(el.innerText) !== shape.text) el.innerText = shape.text
  }, [shape.text])

  const padTop = shape.valign === 'mid'
    ? Math.max(6, (shape.h - shape.fontPx * 1.35) / 2)
    : shape.valign === 'bottom'
      ? Math.max(6, shape.h - shape.fontPx * 1.5 - 8)
      : 6

  return (
    <div
      ref={ref}
      data-shape={shapeIndex}
      className="shape"
      role="textbox"
      aria-label="幻灯片文字"
      contentEditable
      suppressContentEditableWarning
      spellCheck
      style={{
        left: shape.x,
        top: shape.y,
        width: shape.w,
        height: shape.h,
        fontSize: shape.fontPx,
        color: shape.color,
        background: shape.fill ?? 'transparent',
        fontWeight: shape.bold ? 700 : 400,
        textAlign: shape.align,
        paddingTop: padTop,
      }}
      onInput={() => onChange(normalizeSlideText(ref.current?.innerText ?? ''))}
      onBlur={onBlur}
    />
  )
}

function previewText(slide: Deck['slides'][number]) {
  const text = slide.shapes.map((shape) => shape.text.trim()).find(Boolean)
  return text?.split('\n')[0]?.slice(0, 28) || '空白页'
}
