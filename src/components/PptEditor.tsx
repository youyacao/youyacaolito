import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react'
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
  const bufferRef = useRef(buffer)
  const deckRef = useRef(deck)
  const indexRef = useRef(index)
  const undoRef = useRef<Snap[]>([])
  const redoRef = useRef<Snap[]>([])
  const burstRef = useRef<string | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)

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

  function onKeyDown(event: KeyboardEvent) {
    const mod = event.ctrlKey || event.metaKey
    if (!mod) return
    const key = event.key.toLowerCase()
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (key === 'y') {
      event.preventDefault()
      redo()
    }
  }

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
    <div className="editor ppt-editor" onKeyDownCapture={onKeyDown}>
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
        <span className="grow" />
        <span className="quiet">直接点文字即可修改，版式和图片会留下来</span>
      </div>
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

function ShapeView({ shape, onChange, onBlur }: { shape: ShapeModel; onChange: (text: string) => void; onBlur: () => void }) {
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
