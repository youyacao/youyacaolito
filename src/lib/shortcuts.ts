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

export const SHORTCUT_ACTIONS = [
  { id: 'find', label: '查找' },
  { id: 'replace', label: '替换' },
  { id: 'save', label: '保存' },
  { id: 'saveAs', label: '另存为' },
  { id: 'open', label: '打开' },
  { id: 'new', label: '新建' },
  { id: 'print', label: '打印' },
  { id: 'undo', label: '撤销' },
  { id: 'redo', label: '重做' },
  { id: 'selectAll', label: '全选' },
  { id: 'bold', label: '加粗' },
  { id: 'italic', label: '斜体' },
  { id: 'underline', label: '下划线' },
] as const

export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number]['id']

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  find: 'Ctrl+F',
  replace: 'Ctrl+H',
  save: 'Ctrl+S',
  saveAs: 'Ctrl+Shift+S',
  open: 'Ctrl+O',
  new: 'Ctrl+N',
  print: 'Ctrl+P',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  selectAll: 'Ctrl+A',
  bold: 'Ctrl+B',
  italic: 'Ctrl+I',
  underline: 'Ctrl+U',
}

const STORAGE_KEY = 'youyacaolito-shortcuts'
const FIELD_ACTIONS = new Set<ShortcutAction>(['undo', 'redo', 'selectAll', 'bold', 'italic', 'underline'])

let capturing = false
const listeners = new Set<() => void>()

export function setShortcutCapture(active: boolean) {
  capturing = active
}

export function isShortcutCapture() {
  return capturing
}

export function subscribeShortcuts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function loadShortcuts(): Record<ShortcutAction, string> {
  const next = { ...DEFAULT_SHORTCUTS }
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<Record<ShortcutAction, string>>
    for (const action of SHORTCUT_ACTIONS) {
      const chord = raw[action.id]
      if (typeof chord === 'string' && isChord(chord)) next[action.id] = canonicalChord(chord)
    }
  } catch {
    return { ...DEFAULT_SHORTCUTS }
  }
  return next
}

export function saveShortcuts(map: Record<ShortcutAction, string>) {
  const stored: Partial<Record<ShortcutAction, string>> = {}
  for (const action of SHORTCUT_ACTIONS) {
    const chord = canonicalChord(map[action.id] || DEFAULT_SHORTCUTS[action.id])
    if (chord !== DEFAULT_SHORTCUTS[action.id]) stored[action.id] = chord
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  listeners.forEach((listener) => listener())
}

export function chordFromEvent(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string {
  const key = eventKeyName(event.key)
  if (!key) return ''
  const parts: string[] = []
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  parts.push(key)
  return parts.join('+')
}

export function actionForEvent(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target'>,
  map = loadShortcuts(),
): ShortcutAction | null {
  if (capturing) return null
  const chord = chordFromEvent(event)
  if (!chord || !chord.includes('+')) return null
  const action = SHORTCUT_ACTIONS.find((item) => map[item.id] === chord)?.id ?? null
  if (!action) return null
  if (FIELD_ACTIONS.has(action) && isPlainField(event.target)) return null
  return action
}

export function shortcutConflict(map: Record<ShortcutAction, string>, action: ShortcutAction, chord: string): ShortcutAction | null {
  const next = canonicalChord(chord)
  return SHORTCUT_ACTIONS.find((item) => item.id !== action && map[item.id] === next)?.id ?? null
}

function isPlainField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return false
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
}

function eventKeyName(key: string): string {
  if (!key || key === 'Dead' || key === 'Process') return ''
  const named = key.toLowerCase()
  if (named === 'control' || named === 'shift' || named === 'alt' || named === 'meta') return ''
  if (key.length === 1) return key.toUpperCase()
  if (/^f\d{1,2}$/i.test(key)) return key.toUpperCase()
  const aliases: Record<string, string> = {
    escape: 'Esc',
    enter: 'Enter',
    tab: 'Tab',
    backspace: 'Backspace',
    delete: 'Delete',
    insert: 'Insert',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    arrowup: 'Up',
    arrowdown: 'Down',
    arrowleft: 'Left',
    arrowright: 'Right',
    ' ': 'Space',
  }
  return aliases[named] ?? ''
}

function canonicalChord(chord: string): string {
  const parts = chord.split('+').filter(Boolean)
  const key = parts[parts.length - 1] ?? ''
  const mods = new Set(parts.slice(0, -1))
  const ordered = ['Ctrl', 'Alt', 'Shift'].filter((item) => mods.has(item))
  return [...ordered, key.length === 1 ? key.toUpperCase() : key].join('+')
}

function isChord(chord: string): boolean {
  return /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|F\d{1,2}|Esc|Enter|Tab|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right)$/.test(
    canonicalChord(chord),
  )
}
