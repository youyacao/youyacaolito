import { KIND_META, type Kind } from '../lib/kind'
import { Leaf } from './icons'

export function TopBar({
  name,
  dirty,
  kind,
  onBack,
  onSave,
  onSaveAs,
}: {
  name: string
  dirty: boolean
  kind: Kind
  onBack: () => void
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
      <button type="button" className="ghost" onClick={onSaveAs} title="另存为 (Ctrl+Shift+S)">
        另存为
      </button>
      <button type="button" className="primary" onClick={onSave} title="保存 (Ctrl+S)">
        保存
      </button>
    </header>
  )
}
