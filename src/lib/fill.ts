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

import { shiftFormula } from './formula'

export type FillBox = { r1: number; c1: number; r2: number; c2: number }
export type FillCell = { r: number; c: number; value: string }

type Axis = 'down' | 'up' | 'right' | 'left'

function axisOf(box: FillBox, toR: number, toC: number): Axis | null {
  const down = toR > box.r2 ? toR - box.r2 : 0
  const up = toR < box.r1 ? box.r1 - toR : 0
  const right = toC > box.c2 ? toC - box.c2 : 0
  const left = toC < box.c1 ? box.c1 - toC : 0
  const vertical = Math.max(down, up)
  const horizontal = Math.max(right, left)
  if (!vertical && !horizontal) return null
  if (vertical >= horizontal) return down >= up ? 'down' : 'up'
  return right >= left ? 'right' : 'left'
}

export function inFillTarget(box: FillBox, toR: number, toC: number, r: number, c: number): boolean {
  const axis = axisOf(box, toR, toC)
  if (axis === 'down') return r > box.r2 && r <= toR && c >= box.c1 && c <= box.c2
  if (axis === 'up') return r < box.r1 && r >= toR && c >= box.c1 && c <= box.c2
  if (axis === 'right') return c > box.c2 && c <= toC && r >= box.r1 && r <= box.r2
  if (axis === 'left') return c < box.c1 && c >= toC && r >= box.r1 && r <= box.r2
  return false
}

export function fillCells(rows: string[][], box: FillBox, toR: number, toC: number, copy: boolean): FillCell[] {
  const axis = axisOf(box, toR, toC)
  if (!axis) return []
  const vertical = axis === 'down' || axis === 'up'
  const forward = axis === 'down' || axis === 'right'
  const span = vertical ? box.r2 - box.r1 + 1 : box.c2 - box.c1 + 1
  const lines = vertical ? box.c2 - box.c1 + 1 : box.r2 - box.r1 + 1
  const distance = vertical
    ? forward
      ? toR - box.r2
      : box.r1 - toR
    : forward
      ? toC - box.c2
      : box.c1 - toC
  const out: FillCell[] = []
  for (let line = 0; line < lines; line++) {
    const strip = Array.from({ length: span }, (_, index) => {
      const r = vertical ? box.r1 + index : box.r1 + line
      const c = vertical ? box.c1 + line : box.c1 + index
      return rows[r]?.[c] ?? ''
    })
    const numeric = numberSeries(strip)
    const textual = numeric ? null : textSeries(strip)
    for (let step = 1; step <= distance; step++) {
      const r = vertical
        ? forward
          ? box.r2 + step
          : box.r1 - step
        : box.r1 + line
      const c = vertical
        ? box.c1 + line
        : forward
          ? box.c2 + step
          : box.c1 - step
      const srcIndex = (step - 1) % span
      const src = strip[forward ? srcIndex : span - 1 - srcIndex] ?? ''
      const srcR = vertical ? (forward ? box.r1 + srcIndex : box.r2 - srcIndex) : r
      const srcC = vertical ? c : forward ? box.c1 + srcIndex : box.c2 - srcIndex
      out.push({
        r,
        c,
        value: nextValue(src, numeric, textual, step, forward, copy, r - srcR, c - srcC),
      })
    }
  }
  return out
}

function nextValue(
  src: string,
  numeric: { first: number; last: number; step: number } | null,
  textual: { prefix: string; first: number; last: number; step: number; width: number } | null,
  step: number,
  forward: boolean,
  copy: boolean,
  dr: number,
  dc: number,
): string {
  if (copy) return src
  if (src.startsWith('=')) return shiftFormula(src, dr, dc)
  if (numeric) {
    const value = forward ? numeric.last + numeric.step * step : numeric.first - numeric.step * step
    return formatNum(value)
  }
  if (textual) {
    const value = forward ? textual.last + textual.step * step : textual.first - textual.step * step
    const digits = String(Math.trunc(Math.abs(value))).padStart(textual.width, '0')
    return `${textual.prefix}${value < 0 ? '-' : ''}${digits}`
  }
  return src
}

function numberSeries(strip: string[]): { first: number; last: number; step: number } | null {
  if (!strip.length || strip.some((value) => !/^-?\d+(\.\d+)?$/.test(value))) return null
  const nums = strip.map(Number)
  const step = nums.length === 1 ? 1 : nums[1] - nums[0]
  return { first: nums[0], last: nums[nums.length - 1], step }
}

function textSeries(strip: string[]): { prefix: string; first: number; last: number; step: number; width: number } | null {
  const parts = strip.map((value) => /^(.*?)(\d+)$/.exec(value))
  if (parts.some((part) => !part)) return null
  const parsed = parts as RegExpExecArray[]
  const prefix = parsed[0][1]
  if (parsed.some((part) => part[1] !== prefix)) return null
  const nums = parsed.map((part) => Number(part[2]))
  const step = nums.length === 1 ? 1 : nums[1] - nums[0]
  return { prefix, first: nums[0], last: nums[nums.length - 1], step, width: parsed[0][2].length }
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '#ERR'
  const rounded = Math.round((value + Number.EPSILON) * 1e10) / 1e10
  return Object.is(rounded, -0) ? '0' : String(rounded)
}
