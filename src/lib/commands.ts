import { useEffect, useRef } from 'react'
import type { ShortcutAction } from './shortcuts'

const stacks = new Map<ShortcutAction, Array<() => void>>()

export function registerCommand(action: ShortcutAction, handler: () => void) {
  const list = stacks.get(action) ?? []
  list.push(handler)
  stacks.set(action, list)
  return () => {
    const current = stacks.get(action) ?? []
    const next = current.filter((item) => item !== handler)
    if (next.length) stacks.set(action, next)
    else stacks.delete(action)
  }
}

export function runCommand(action: ShortcutAction): boolean {
  const list = stacks.get(action)
  const handler = list?.[list.length - 1]
  if (!handler) return false
  handler()
  return true
}

export function useCommand(action: ShortcutAction, handler: () => void) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => registerCommand(action, () => ref.current()), [action])
}
