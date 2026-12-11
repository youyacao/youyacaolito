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

const DB_NAME = 'youyacaolito'
const STORE = 'recent'

export type RecentItem = {
  id: string
  name: string
  kind: Kind
  openedAt: number
  handle?: FileSystemFileHandle
  path?: string
}

export async function listRecent(): Promise<RecentItem[]> {
  const db = await openDb()
  const items = await request<RecentItem[]>(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())
  return items.sort((a, b) => b.openedAt - a.openedAt).slice(0, 12)
}

export async function remember(handle: FileSystemFileHandle, kind: Kind) {
  const db = await openDb()
  const items = await request<RecentItem[]>(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())
  let id: string = crypto.randomUUID()
  for (const item of items) {
    try {
      if (item.handle && (await item.handle.isSameEntry(handle))) {
        id = item.id
        break
      }
    } catch {
      /* keep looking */
    }
  }
  const next: RecentItem = { id, name: handle.name, kind, openedAt: Date.now(), handle }
  const tx = db.transaction(STORE, 'readwrite')
  tx.objectStore(STORE).put(next)
  const fresh = items.filter((item) => item.id !== id).concat(next).sort((a, b) => b.openedAt - a.openedAt)
  fresh.slice(12).forEach((item) => tx.objectStore(STORE).delete(item.id))
  await transactionDone(tx)
}

export async function forget(id: string) {
  const db = await openDb()
  const tx = db.transaction(STORE, 'readwrite')
  tx.objectStore(STORE).delete(id)
  await transactionDone(tx)
}

export async function fileFromRecent(item: RecentItem): Promise<File | null> {
  if (!item.handle) return null
  if (item.handle.requestPermission) {
    const permission = await item.handle.requestPermission({ mode: 'read' })
    if (permission !== 'granted') return null
  }
  return item.handle.getFile()
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
