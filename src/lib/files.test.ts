import { describe, expect, it } from 'vitest'
import { openSizeError } from './files'

const MB = 1024 * 1024

describe('open size', () => {
  it('opens a presentation larger than 80MB', () => {
    expect(openSizeError('slide', 80 * MB + 1)).toBeNull()
    expect(openSizeError('slide', 200 * MB)).toBeNull()
  })

  it('still stops a presentation over 2GB', () => {
    expect(openSizeError('slide', 2 * 1024 * MB + 1)).toBe('这份演示文稿超过 2GB，这一版先不打开。')
  })

  it('keeps the 80MB limit for Word and Excel', () => {
    expect(openSizeError('word', 80 * MB + 1)).toBe('文件超过 80MB，这一版先不打开。')
    expect(openSizeError('sheet', 80 * MB + 1)).toBe('文件超过 80MB，这一版先不打开。')
    expect(openSizeError('word', 80 * MB)).toBeNull()
  })
})
