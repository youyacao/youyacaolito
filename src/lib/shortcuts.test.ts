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

import { describe, expect, it } from 'vitest'
import { actionForEvent, chordFromEvent, DEFAULT_SHORTCUTS, shortcutConflict } from './shortcuts'

describe('shortcuts', () => {
  it('uses Office-style chords', () => {
    expect(chordFromEvent({ key: 'f', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe('Ctrl+F')
    expect(chordFromEvent({ key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true })).toBe('Ctrl+Shift+S')
    expect(chordFromEvent({ key: 'h', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe('Ctrl+H')
    expect(DEFAULT_SHORTCUTS.find).toBe('Ctrl+F')
    expect(DEFAULT_SHORTCUTS.replace).toBe('Ctrl+H')
    expect(DEFAULT_SHORTCUTS.bold).toBe('Ctrl+B')
  })

  it('opens find from Ctrl+F and leaves undo to a text field', () => {
    const input = document.createElement('input')
    expect(actionForEvent({ key: 'f', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, target: input })).toBe('find')
    expect(actionForEvent({ key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, target: input })).toBeNull()
    expect(actionForEvent({ key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, target: document.body })).toBe('undo')
  })

  it('rejects a chord already used by another command', () => {
    expect(shortcutConflict(DEFAULT_SHORTCUTS, 'find', 'Ctrl+S')).toBe('save')
    expect(shortcutConflict(DEFAULT_SHORTCUTS, 'find', 'Ctrl+F')).toBeNull()
  })
})
