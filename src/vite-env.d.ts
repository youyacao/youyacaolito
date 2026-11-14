/// <reference types="vite/client" />

import type { LitoDesktop } from './lib/desktop'

declare global {
  interface FileSystemHandle {
    requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
  }

  interface Window {
    showOpenFilePicker?: (options?: {
      multiple?: boolean
      types?: { description?: string; accept: Record<string, string[]> }[]
    }) => Promise<FileSystemFileHandle[]>
    showSaveFilePicker?: (options?: {
      suggestedName?: string
      types?: { description?: string; accept: Record<string, string[]> }[]
    }) => Promise<FileSystemFileHandle>
    litoDesktop?: LitoDesktop
  }
}

export {}
