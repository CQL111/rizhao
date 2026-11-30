import type { AnnualResult } from '../domain/solar/annual'
import { COLORS, setupHiDpi } from './canvas'

const MONTH_LABEL = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

/**
 * 全年日照热力图：列 = 一天 24 小时，行 = 365 天（按月份分组着色）。
 * 颜色：日照=暖橙，被遮挡=冷灰，夜间=近黑。
 */
export function drawHeatmap(canvas: HTMLCanvasElement, result: AnnualResult): void {
  const rows = result.rows
  const rowH = 2.2
  const top = 22
  const bottom = 20
  const left = 34
  const right = 8
  const cssH = top + rows.length * rowH + bottom + 64 // 底部留出每月柱状
  const ctx = setupHiDpi(canvas, cssH)
  const W = canvas.clientWidth
  const plotW = W - left - right
  const cols = 24
  const colW = plotW / cols

  // 列刻度（小时）
  ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
  ctx.fillStyle = COLORS.axis
  ctx.textAlign = 'center'
  for (let h = 0; h <= 24; h += 4) {
    const x = left + (h / cols) * plotW
    ctx.fillText(`${h}时`, Math.min(Math.max(x, left + 10), left + plotW - 10), 12)
  }

  // 逐日逐小时
  for (let r = 0; r < rows.length; r++) {
    const y = top + r * rowH
    const cells = rows[r].cells
    // 每月起始画一条细分隔线
    const isMonthStart = rows[r].day === 1
    for (let c = 0; c < cols; c++) {
      const s = cells[c]
      ctx.fillStyle = s === 'lit' ? COLORS.lit : s === 'blocked' ? COLORS.blocked : COLORS.night
      ctx.fillRect(left + c * colW, y, colW + 0.4, rowH + 0.4)
    }
    if (isMonthStart) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(left, y, plotW, 0.5)
    }
  }

  // 左侧月份标签
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  let lastMonth = -1
  for (let r = 0; r < rows.length; r++) {
    const m = rows[r].month0
    if (m !== lastMonth && rows[r].day === 1) {
      lastMonth = m
      ctx.fillStyle = COLORS.axis
      ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
      ctx.fillText(MONTH_LABEL[m], left - 6, top + r * rowH + rowH)
    }
  }

  // 底部：12 个月日均日照柱状
  const barsTop = top + rows.length * rowH + 14
  const barsH = 46
  const barMax = Math.max(1, ...result.monthlyAvg)
  ctx.textAlign = 'left'
  ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
  ctx.fillStyle = COLORS.axis
  ctx.fillText('每月日均日照', left, barsTop - 3)
  for (let m = 0; m < 12; m++) {
    const bw = plotW / 12
    const x = left + m * bw + bw * 0.18
    const h = (result.monthlyAvg[m] / barMax) * barsH
    const y = barsTop + barsH - h
    ctx.fillStyle = m === 11 || m === 0 ? COLORS.litSoft : COLORS.lit
    ctx.globalAlpha = 0.9
    ctx.fillRect(x, y, bw * 0.64, h)
    ctx.globalAlpha = 1
    ctx.fillStyle = COLORS.text
    ctx.textAlign = 'center'
    ctx.font = '9px -apple-system, "PingFang SC", sans-serif'
    ctx.fillText(`${Math.round(result.monthlyAvg[m] / 60)}h`, x + bw * 0.32, barsTop + barsH + 11)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = COLORS.axis
  ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(
    `全年日均 ${(result.yearAvg / 60).toFixed(1)} 小时`,
    left + plotW / 2,
    barsTop + barsH + 26,
  )
}
