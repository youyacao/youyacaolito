import { KIND_META, type Kind } from '../lib/kind'
import { Leaf } from './icons'

export function TopBar({
  name,
  dirty,
  kind,
  saveLabel,
  saveAsLabel,
  onBack,
  onSettings,
  onSave,
  onSaveAs,
}: {
  name: string
  dirty: boolean
  kind: Kind
  saveLabel: string
  saveAsLabel: string
  onBack: () => void
  onSettings: () => void
  onSave: () => void
  onSaveAs: () => void
}) {
  return (
    <header className="top">
      <button type="button" className="ghost" onClick={onBack}>
        返回
      </button>
      <Leaf size={26} />
      <div className="docname" title={name}>
        <strong>{name}</strong>
        {dirty && <em>未保存</em>}
      </div>
      <span className="kind-pill">{KIND_META[kind].label}</span>
      <span className="grow" />
      <button type="button" className="ghost" onClick={onSettings}>
        设置
      </button>
      <button type="button" className="ghost" onClick={onSaveAs} title={`另存为 (${saveAsLabel})`}>
        另存为
      </button>
      <button type="button" className="primary" onClick={onSave} title={`保存 (${saveLabel})`}>
        保存
      </button>
    </header>
  )
}
