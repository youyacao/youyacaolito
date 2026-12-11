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
