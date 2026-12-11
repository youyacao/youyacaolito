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

import type { Kind } from './kind'
import type { RecentItem } from './recent'

const KEY = 'youyacaolito-desktop-recent'

export type DesktopFile = {
  name: string
  path: string
  bytes: ArrayBuffer
}

export type LitoDesktop = {
  pickOpen: (kind?: Kind | 'all') => Promise<DesktopFile | null>
  pickPaths: (kind?: Kind | 'all') => Promise<string[]>
  openPath: (filePath: string) => Promise<boolean>
  openBlank: (kind: Kind) => Promise<boolean>
  takeBlank: () => Promise<Kind | null>
  armClose: () => void
  finishClose: () => void
  onAskClose: (callback: () => void) => () => void
  readFile: (path: string) => Promise<DesktopFile | null>
  saveFile: (opts: {
    bytes: ArrayBuffer
    name: string
    path?: string
    forcePicker?: boolean
    ext: string
  }) => Promise<{ name: string; path: string } | null>
  takeLaunchFile: () => Promise<string | null>
  onOpenPath: (callback: () => void) => () => void
  pathForFile: (file: File) => string
  cacheInfo: () => Promise<{ cacheDir: string; activeDir: string; defaultDir: string }>
  setCacheDir: (dir: string) => Promise<{ cacheDir: string; activeDir: string; defaultDir: string }>
  pickDirectory: () => Promise<string | null>
  relaunch: () => Promise<void>
  setTaskIcon: (kind: Kind | 'home', filePath?: string) => Promise<void>
}

type StoredRecent = {
  name: string
  kind: Kind
  openedAt: number
  path: string
}

export function listDesktopRecent(): RecentItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as StoredRecent[]
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item) => item && typeof item.path === 'string' && item.path)
      .slice(0, 12)
      .map((item) => ({
        id: item.path,
        name: item.name,
        kind: item.kind,
        openedAt: item.openedAt,
        path: item.path,
      }))
  } catch {
    return []
  }
}

export function rememberDesktop(filePath: string, name: string, kind: Kind) {
  const next: StoredRecent[] = [
    { path: filePath, name, kind, openedAt: Date.now() },
    ...listDesktopRecent()
      .filter((item) => item.path && item.path !== filePath)
      .map((item) => ({ path: item.path as string, name: item.name, kind: item.kind, openedAt: item.openedAt })),
  ].slice(0, 12)
  localStorage.setItem(KEY, JSON.stringify(next))
}

export function forgetDesktop(id: string) {
  const next = listDesktopRecent()
    .filter((item) => item.id !== id && item.path !== id)
    .map((item) => ({ path: item.path, name: item.name, kind: item.kind, openedAt: item.openedAt }))
  localStorage.setItem(KEY, JSON.stringify(next))
}
