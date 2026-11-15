import type { KeyboardEvent, ReactNode } from 'react'

export function FindBar({
  query,
  replacement,
  note,
  onQuery,
  onReplacement,
  onQueryKeyDown,
  onClose,
  children,
}: {
  query: string
  replacement: string
  note: string
  onQuery: (value: string) => void
  onReplacement: (value: string) => void
  onQueryKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className="findbar" role="search">
      <input
        className="find-input"
        value={query}
        autoFocus
        aria-label="查找内容"
        placeholder="查找内容"
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={onQueryKeyDown}
      />
      <input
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
