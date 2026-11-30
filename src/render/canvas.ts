/** 让 canvas 在高分屏上清晰：返回 [dpr, widthCss, heightCss]。 */
export function setupHiDpi(canvas: HTMLCanvasElement, cssH: number): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const cssW = canvas.clientWidth || 360
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  canvas.style.height = `${cssH}px`
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssW, cssH)
  return ctx
}

export const COLORS = {
  lit: '#ffb703',
  litSoft: '#ffd166',
  blocked: '#3a4666',
  blockedSoft: '#55618a',
  night: '#0d1428',
  grid: '#2a3350',
  axis: '#6b7799',
  text: '#c7d0e6',
  faint: '#1a2138',
  sun: '#ffe08a',
  arc: '#ff9f1c',
  sky: '#4cc9f0',
}
