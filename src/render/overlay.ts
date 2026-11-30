import type { SkylinePoint } from '../domain/skyline/model'
import { elevationAt } from '../domain/skyline/model'
import { norm360 } from '../domain/angles'
import type { WindowConfig } from '../domain/skyline/capture'
import { elevationToYRatio, xRatioToAzimuth, azimuthToXRatio } from '../domain/skyline/capture'
import type { SunPathPoint } from '../domain/skyline/overlay'
import { COLORS, setupHiDpi } from './canvas'

export interface ChartLayout {
  left: number
  right: number
  top: number
  bottom: number
  cssH: number
}

function layout(canvas: HTMLCanvasElement): ChartLayout {
  const cssH = 230
  const W = canvas.clientWidth
  return { left: 34, right: W - 12, top: 16, bottom: cssH - 26, cssH }
}

function xOf(az: number, w: WindowConfig, L: ChartLayout): number {
  return L.left + azimuthToXRatio(az, w) * (L.right - L.left)
}
function yOf(el: number, w: WindowConfig, L: ChartLayout): number {
  return L.top + elevationToYRatio(el, w) * (L.bottom - L.top)
}
const inside = (xr: number) => xr >= -0.01 && xr <= 1.01

function drawFrame(ctx: CanvasRenderingContext2D, L: ChartLayout, w: WindowConfig): void {
  ctx.fillStyle = COLORS.faint
  ctx.fillRect(L.left, L.top, L.right - L.left, L.bottom - L.top)

  ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (let el = w.minElevation; el <= w.maxElevation; el += 15) {
    const y = yOf(el, w, L)
    ctx.strokeStyle = COLORS.grid
    ctx.globalAlpha = 0.45
    ctx.beginPath()
    ctx.moveTo(L.left, y)
    ctx.lineTo(L.right, y)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = COLORS.axis
    ctx.fillText(`${el}°`, L.left - 6, y)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const compassLabels: Record<number, string> = {
    0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW',
  }
  for (let az = 0; az < 360; az += 30) {
    const xr = azimuthToXRatio(az, w)
    if (!inside(xr)) continue
    const x = xOf(az, w, L)
    ctx.strokeStyle = COLORS.grid
    ctx.globalAlpha = 0.4
    ctx.beginPath()
    ctx.moveTo(x, L.top)
    ctx.lineTo(x, L.bottom)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = COLORS.axis
    ctx.fillText(compassLabels[az] || `${az}°`, x, L.bottom + 6)
  }
}

/** 遮挡剖面：在窗口范围内按 0.5° 采样，画成实心区域（被挡住的天空）。 */
function drawSkyline(ctx: CanvasRenderingContext2D, pts: SkylinePoint[], L: ChartLayout, w: WindowConfig): void {
  const steps = Math.max(24, Math.round(w.spanAzimuth / 0.5))
  ctx.beginPath()
  ctx.moveTo(L.left, L.bottom)
  for (let i = 0; i <= steps; i++) {
    const az = xRatioToAzimuth(i / steps, w)
    const el = Math.max(w.minElevation, elevationAt(pts, az))
    ctx.lineTo(xOf(az, w, L), yOf(el, w, L))
  }
  ctx.lineTo(L.right, L.bottom)
  ctx.closePath()
  const grad = ctx.createLinearGradient(0, L.top, 0, L.bottom)
  grad.addColorStop(0, 'rgba(58,70,102,0.95)')
  grad.addColorStop(1, 'rgba(38,46,70,0.65)')
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = COLORS.blockedSoft
  ctx.lineWidth = 1.5
  ctx.stroke()

  for (const p of pts) {
    if (!inside(azimuthToXRatio(p.azimuth, w))) continue
    ctx.beginPath()
    ctx.arc(xOf(p.azimuth, w, L), yOf(p.elevation, w, L), 3, 0, Math.PI * 2)
    ctx.fillStyle = COLORS.blockedSoft
    ctx.fill()
    ctx.strokeStyle = '#0b1020'
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

/** 太阳轨迹：仅在窗口内且地平线以上按线段绘制。 */
function drawSunPath(ctx: CanvasRenderingContext2D, path: SunPathPoint[], L: ChartLayout, w: WindowConfig): void {
  let prev: { x: number; y: number } | null = null
  for (const p of path) {
    if (p.altitude <= 0) {
      prev = null
      continue
    }
    const xr = azimuthToXRatio(p.azimuth, w)
    const x = xOf(p.azimuth, w, L)
    const y = yOf(p.altitude, w, L)
    const lit = p.state === 'lit'
    if (prev && inside(xr)) {
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.lineTo(x, y)
      ctx.strokeStyle = lit ? COLORS.arc : 'rgba(255,159,28,0.30)'
      ctx.lineWidth = lit ? 2.5 : 1.5
      ctx.stroke()
    }
    prev = inside(xr) ? { x, y } : null
  }
}

function drawSunMarker(
  ctx: CanvasRenderingContext2D,
  sun: { azimuth: number; altitude: number; state: 'lit' | 'blocked' | 'night' } | null,
  L: ChartLayout,
  w: WindowConfig,
): void {
  if (!sun || sun.altitude <= 0) return
  const xr = azimuthToXRatio(sun.azimuth, w)
  if (!inside(xr)) return
  const x = xOf(sun.azimuth, w, L)
  const y = yOf(sun.altitude, w, L)
  ctx.beginPath()
  ctx.arc(x, y, 13, 0, Math.PI * 2)
  ctx.fillStyle = sun.state === 'lit' ? 'rgba(255,224,138,0.25)' : 'rgba(150,160,190,0.18)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y, 7, 0, Math.PI * 2)
  ctx.fillStyle = sun.state === 'lit' ? COLORS.sun : '#9aa4c0'
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.2
  ctx.stroke()
}

export interface OverlayData {
  skyline: SkylinePoint[]
  window: WindowConfig
  arcs: { path: SunPathPoint[]; label: string; color?: string }[]
  currentSun: { azimuth: number; altitude: number; state: 'lit' | 'blocked' | 'night' } | null
}

export function drawOverlay(canvas: HTMLCanvasElement, data: OverlayData): ChartLayout {
  const L = layout(canvas)
  const ctx = setupHiDpi(canvas, L.cssH)
  drawFrame(ctx, L, data.window)
  drawSkyline(ctx, data.skyline, L, data.window)
  for (const arc of data.arcs) drawSunPath(ctx, arc.path, L, data.window)
  drawSunMarker(ctx, data.currentSun, L, data.window)
  return L
}

export function hitTestOverlay(
  clientX: number,
  canvas: HTMLCanvasElement,
  L: ChartLayout,
  w: WindowConfig,
  skyline: SkylinePoint[],
) {
  const rect = canvas.getBoundingClientRect()
  const xr = (clientX - rect.left - L.left) / (L.right - L.left)
  if (xr < 0 || xr > 1) return null
  const az = norm360(xRatioToAzimuth(xr, w))
  return { azimuth: az, elev: elevationAt(skyline, az) }
}
