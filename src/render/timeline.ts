import type { SunlightState, TimeSample } from '../domain/solar/daylight'
import { COLORS, setupHiDpi } from './canvas'

export interface TimelineLayout {
  left: number
  right: number
  top: number
  barH: number
}

/**
 * 当日日照时间轴：一条 24h 的彩带，叠加关键时刻与“当前时刻”指针。
 * 返回布局供外层做命中测试（点击↔时刻联动）。
 */
export function drawTimeline(
  canvas: HTMLCanvasElement,
  samples: TimeSample[],
  states: SunlightState[],
  currentHour: number,
): TimelineLayout {
  const cssH = 132
  const ctx = setupHiDpi(canvas, cssH)
  const W = canvas.clientWidth
  const L: TimelineLayout = { left: 18, right: W - 18, top: 40, barH: 34 }
  const barW = L.right - L.left

  const xOf = (h: number) => L.left + (h / 24) * barW

  // 时间刻度
  ctx.font = '11px -apple-system, "PingFang SC", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  for (let h = 0; h <= 24; h += 3) {
    const x = xOf(h)
    ctx.strokeStyle = COLORS.grid
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(x, L.top - 6)
    ctx.lineTo(x, L.top + L.barH + 6)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = COLORS.axis
    ctx.fillText(`${h}`, Math.min(x, L.right - 6), L.top + L.barH + 18)
  }

  // 逐采样画状态条
  const n = samples.length
  for (let i = 0; i < n; i++) {
    const h = samples[i].wallHour
    const nextH = i + 1 < n ? samples[i + 1].wallHour : 24
    const x0 = xOf(h)
    const x1 = Math.max(xOf(nextH), x0 + 1)
    const s = states[i]
    ctx.fillStyle = s === 'lit' ? COLORS.lit : s === 'blocked' ? COLORS.blocked : COLORS.night
    ctx.fillRect(x0, L.top, x1 - x0 + 0.5, L.barH)
  }

  // 太阳能照到的高亮描边（顶部一条细线，提升可读性）
  ctx.save()
  ctx.beginPath()
  ctx.rect(L.left, L.top, barW, 3)
  ctx.clip()
  for (let i = 0; i < n; i++) {
    if (states[i] !== 'lit') continue
    const h = samples[i].wallHour
    ctx.fillStyle = COLORS.litSoft
    ctx.fillRect(xOf(h), L.top, Math.max(1, barW / n), 3)
  }
  ctx.restore()

  // 外框
  ctx.strokeStyle = COLORS.grid
  ctx.lineWidth = 1
  ctx.strokeRect(L.left + 0.5, L.top + 0.5, barW - 1, L.barH - 1)

  // 当前时刻指针
  const cx = xOf(Math.max(0, Math.min(24, currentHour)))
  ctx.strokeStyle = COLORS.sky
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, L.top - 8)
  ctx.lineTo(cx, L.top + L.barH + 8)
  ctx.stroke()
  ctx.fillStyle = COLORS.sky
  ctx.beginPath()
  ctx.arc(cx, L.top - 8, 3.5, 0, Math.PI * 2)
  ctx.fill()

  // 图例
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const legend: [string, string][] = [
    ['日照', COLORS.lit],
    ['被遮挡', COLORS.blocked],
    ['夜间', COLORS.night],
  ]
  let lx = L.left
  const ly = L.top + L.barH + 26
  for (const [label, color] of legend) {
    ctx.fillStyle = color
    ctx.fillRect(lx, ly - 5, 10, 10)
    ctx.fillStyle = COLORS.text
    ctx.font = '11px -apple-system, "PingFang SC", sans-serif'
    ctx.fillText(label, lx + 14, ly)
    lx += 14 + ctx.measureText(label).width + 18
  }

  return L
}

/** 点击 x 换算到墙钟小时（配合外层命中测试）。 */
export function xToHour(clientX: number, canvas: HTMLCanvasElement, currentLayout: TimelineLayout | null): number {
  const rect = canvas.getBoundingClientRect()
  const x = clientX - rect.left
  const L = currentLayout ?? { left: 18, right: canvas.clientWidth - 18, top: 40, barH: 34 }
  const ratio = (x - L.left) / (L.right - L.left)
  return Math.max(0, Math.min(24, ratio * 24))
}
