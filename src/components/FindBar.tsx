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

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

export function FindBar({
  query,
  replacement,
  note,
  focusField = 'query',
  focusTick = 0,
  onQuery,
  onReplacement,
  onQueryKeyDown,
  onClose,
  children,
}: {
  query: string
  replacement: string
  note: string
  focusField?: 'query' | 'replace'
  focusTick?: number
  onQuery: (value: string) => void
  onReplacement: (value: string) => void
  onQueryKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  onClose: () => void
  children: ReactNode
}) {
  const queryRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = focusField === 'replace' ? replaceRef.current : queryRef.current
    input?.focus()
    input?.select()
  }, [focusField, focusTick])

  return (
    <div className="findbar" role="search">
      <input
        ref={queryRef}
        className="find-input"
        value={query}
        aria-label="查找内容"
        placeholder="查找内容"
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={onQueryKeyDown}
      />
      <input
        ref={replaceRef}
        className="find-input"
        value={replacement}
        aria-label="替换内容"
        placeholder="替换内容"
        onChange={(event) => onReplacement(event.target.value)}
        onKeyDown={onQueryKeyDown}
      />
      {children}
      <span className="find-note">{note}</span>
      <button type="button" className="tool" onClick={onClose}>
        关闭
      </button>
    </div>
  )
}
