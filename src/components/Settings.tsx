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

import { useEffect, useState } from 'react'
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  chordFromEvent,
  loadShortcuts,
  saveShortcuts,
  setShortcutCapture,
  shortcutConflict,
  type ShortcutAction,
} from '../lib/shortcuts'

type CacheInfo = { cacheDir: string; activeDir: string; defaultDir: string }

export function Settings({ onClose }: { onClose: () => void }) {
  const [map, setMap] = useState(loadShortcuts)
  const [armed, setArmed] = useState<ShortcutAction | null>(null)
  const [note, setNote] = useState('')
  const [cache, setCache] = useState<CacheInfo | null>(null)
  const [draft, setDraft] = useState('')
  const [cacheNote, setCacheNote] = useState('')

  useEffect(() => {
    const desktop = window.litoDesktop
    if (!desktop) return
    void desktop.cacheInfo().then((info) => {
      setCache(info)
      setDraft(info.cacheDir)
    }).catch(() => setCacheNote('没有读到当前的缓存位置。'))
  }, [])

  useEffect(() => {
    if (!armed) return
    setShortcutCapture(true)
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setArmed(null)
        return
      }
      const chord = chordFromEvent(event)
      if (!chord.includes('+')) return
      const taken = shortcutConflict(map, armed, chord)
      if (taken) {
        const label = SHORTCUT_ACTIONS.find((item) => item.id === taken)?.label ?? taken
        setNote(`这个快捷键已经用于「${label}」。`)
        setArmed(null)
        return
      }
      const next = { ...map, [armed]: chord }
      setMap(next)
      saveShortcuts(next)
      setNote(`「${SHORTCUT_ACTIONS.find((item) => item.id === armed)?.label ?? ''}」已改为 ${chord}。`)
      setArmed(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      setShortcutCapture(false)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [armed, map])

  async function chooseFolder() {
    const desktop = window.litoDesktop
    if (!desktop) return
    const picked = await desktop.pickDirectory()
    if (picked) setDraft(picked)
  }

  async function applyCache(dir: string) {
    const desktop = window.litoDesktop
    if (!desktop) return
    setCacheNote('')
    try {
      const saved = await desktop.setCacheDir(dir)
      setCache(saved)
      setDraft(saved.cacheDir)
      setCacheNote(dir ? '已记住新的缓存位置。重新启动后才会改过去。' : '已恢复默认缓存位置。重新启动后生效。')
    } catch (err) {
      setCacheNote(err instanceof Error && err.message ? err.message : '这个缓存位置没有保存。')
    }
  }

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="设置">
      <div className="settings-panel">
        <div className="settings-head">
          <h2>设置</h2>
          <button type="button" className="ghost" onClick={onClose}>
            关闭
          </button>
        </div>
        <section>
          <h3>快捷键</h3>
          <p className="quiet">默认按 Office 的习惯。点右侧按钮后，直接按下新的组合键。</p>
          <table className="settings-table">
            <tbody>
              {SHORTCUT_ACTIONS.map((action) => (
                <tr key={action.id}>
                  <td>{action.label}</td>
                  <td>
                    <button
                      type="button"
                      className={armed === action.id ? 'chord armed' : 'chord'}
                      onClick={() => {
                        setNote('')
                        setArmed(action.id)
                      }}
                    >
                      {armed === action.id ? '请按快捷键' : map[action.id]}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="textish"
                      onClick={() => {
                        const next = { ...map, [action.id]: DEFAULT_SHORTCUTS[action.id] }
                        setMap(next)
                        saveShortcuts(next)
                        setNote(`「${action.label}」已恢复为 ${DEFAULT_SHORTCUTS[action.id]}。`)
                      }}
                    >
                      恢复
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {note ? <p className="find-note">{note}</p> : null}
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setMap({ ...DEFAULT_SHORTCUTS })
              saveShortcuts({ ...DEFAULT_SHORTCUTS })
              setNote('快捷键已全部恢复默认。')
            }}
          >
            全部恢复默认
          </button>
        </section>
        <section>
          <h3>缓存位置</h3>
          <p className="quiet">缓存会占用磁盘。可以换到其他磁盘上的文件夹。设置本身仍留在原来的位置。</p>
          {window.litoDesktop && cache ? (
            <>
              <p className="quiet">当前使用：{cache.activeDir}</p>
              <div className="cache-row">
                <input
                  className="cache-path"
                  aria-label="缓存位置"
                  value={draft}
                  placeholder={cache.defaultDir}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <button type="button" className="ghost" onClick={() => void chooseFolder()}>
                  浏览
                </button>
              </div>
              <div className="modal-actions">
                <button type="button" className="ghost" onClick={() => void applyCache('')}>
                  恢复默认位置
                </button>
                <button type="button" className="primary" onClick={() => void applyCache(draft.trim())}>
                  保存
                </button>
                <button type="button" className="primary" onClick={() => void window.litoDesktop?.relaunch()}>
                  重新启动
                </button>
              </div>
            </>
          ) : (
            <p className="quiet">更换缓存位置只在安装版里可用。</p>
          )}
          {cacheNote ? <p className="find-note">{cacheNote}</p> : null}
        </section>
      </div>
    </div>
  )
}
