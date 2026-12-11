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
