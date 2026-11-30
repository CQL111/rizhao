import { useEffect, useRef, useState } from 'react'
import type { SkylinePoint } from '../domain/skyline/model'
import { azimuthToXRatio, elevationToYRatio, xRatioToAzimuth, yRatioToElevation, type WindowConfig } from '../domain/skyline/capture'
import { impliedFloors } from '../domain/skyline/estimate'

const cssH = 250

function computeWindowXY(
  clientX: number,
  clientY: number,
  rect: { width: number },
  w: WindowConfig,
) {
  const L = { left: 34, right: rect.width - 12, top: 16, bottom: cssH - 26 }
  const xr = (clientX - L.left) / (L.right - L.left)
  const yr = (clientY - L.top) / (L.bottom - L.top)
  if (xr < 0 || xr > 1 || yr < 0 || yr > 1) return null
  return { az: xRatioToAzimuth(xr, w), el: yRatioToElevation(yr, w), xr, yr }
}

/**
 * 交互式遮挡剖面录入：点击在楼顶轮廓落点；拖动已有点微调；双击删点。
 * 完全基于“方位-仰角”平面，不依赖照片或相机。
 */
export function SkylineEditor({
  skyline,
  onChange,
  windowConfig,
}: {
  skyline: SkylinePoint[]
  onChange: (s: SkylinePoint[]) => void
  windowConfig: WindowConfig
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [hover, setHover] = useState<{ az: number; el: number } | null>(null)
  const [ctxDist, setCtxDist] = useState('50')
  const [ctxEye, setCtxEye] = useState('10')

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cssW = canvas.clientWidth || 360
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    canvas.style.height = `${cssH}px`
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const L = { left: 34, right: cssW - 12, top: 16, bottom: cssH - 26 }
    const w = windowConfig
    const xOf = (az: number) => L.left + azimuthToXRatio(az, w) * (L.right - L.left)
    const yOf = (el: number) => L.top + elevationToYRatio(el, w) * (L.bottom - L.top)

    const bg = ctx.createLinearGradient(0, L.top, 0, L.bottom)
    bg.addColorStop(0, '#16223a')
    bg.addColorStop(1, '#2b2320')
    ctx.fillStyle = bg
    ctx.fillRect(L.left, L.top, L.right - L.left, L.bottom - L.top)

    ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
    for (let el = w.minElevation; el <= w.maxElevation; el += 15) {
      const y = yOf(el)
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.moveTo(L.left, y)
      ctx.lineTo(L.right, y)
      ctx.stroke()
      ctx.fillStyle = '#8b97b8'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${el}°`, L.left - 6, y)
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    for (let az = 0; az < 360; az += 30) {
      const xr = azimuthToXRatio(az, w)
      if (xr < -0.01 || xr > 1.01) continue
      const x = xOf(az)
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'
      ctx.beginPath()
      ctx.moveTo(x, L.top)
      ctx.lineTo(x, L.bottom)
      ctx.stroke()
      ctx.fillStyle = '#8b97b8'
      const lbl = az === 0 ? 'N' : az === 90 ? 'E' : az === 180 ? 'S' : az === 270 ? 'W' : `${az}°`
      ctx.fillText(lbl, x, L.bottom + 6)
    }

    const sorted = [...skyline].sort((a, b) => azimuthToXRatio(a.azimuth, w) - azimuthToXRatio(b.azimuth, w))
    if (sorted.length) {
      ctx.beginPath()
      ctx.moveTo(xOf(sorted[0].azimuth), L.bottom)
      for (const p of sorted) ctx.lineTo(xOf(p.azimuth), yOf(Math.max(w.minElevation, p.elevation)))
      ctx.lineTo(xOf(sorted[sorted.length - 1].azimuth), L.bottom)
      ctx.closePath()
      const grad = ctx.createLinearGradient(0, L.top, 0, L.bottom)
      grad.addColorStop(0, 'rgba(72,85,120,0.9)')
      grad.addColorStop(1, 'rgba(44,52,78,0.8)')
      ctx.fillStyle = grad
      ctx.fill()
      ctx.strokeStyle = '#9fb0d8'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }

    sorted.forEach((p) => {
      ctx.beginPath()
      ctx.arc(xOf(p.azimuth), yOf(p.elevation), 6, 0, Math.PI * 2)
      ctx.fillStyle = '#ffd166'
      ctx.fill()
      ctx.strokeStyle = '#1a1200'
      ctx.lineWidth = 1.5
      ctx.stroke()
    })

    // 中心朝向竖线
    ctx.strokeStyle = 'rgba(76,201,240,0.5)'
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(xOf(w.centerAzimuth), L.top)
    ctx.lineTo(xOf(w.centerAzimuth), L.bottom)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = 'rgba(232,236,247,0.55)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('沿楼顶/遮挡物轮廓点一下', L.left + 8, L.top + 6)

    if (hover) {
      ctx.fillStyle = 'rgba(255,209,102,0.6)'
      ctx.beginPath()
      ctx.arc(xOf(hover.az), yOf(Math.max(w.minElevation, hover.el)), 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }, [skyline, windowConfig, hover])

  const findNearby = (clientX: number, clientY: number): number => {
    const c = ref.current!
    const rect = c.getBoundingClientRect()
    const L = { left: 34, right: rect.width - 12, top: 16, bottom: cssH - 26 }
    let best = -1
    let bestD = 22
    skyline.forEach((p, i) => {
      const x = L.left + azimuthToXRatio(p.azimuth, windowConfig) * (L.right - L.left)
      const y = L.top + elevationToYRatio(p.elevation, windowConfig) * (L.bottom - L.top)
      const d = Math.hypot(clientX - rect.left - x, clientY - rect.top - y)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }

  return (
    <div>
      <canvas
        ref={ref}
        style={{ touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const near = findNearby(e.clientX, e.clientY)
          if (near >= 0) {
            setDragIdx(near)
          } else {
            const rect = e.currentTarget.getBoundingClientRect()
            const pt = computeWindowXY(e.clientX - rect.left, e.clientY - rect.top, { width: rect.width }, windowConfig)
            if (pt) onChange([...skyline, { azimuth: pt.az, elevation: pt.el }])
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const pt = computeWindowXY(e.clientX - rect.left, e.clientY - rect.top, { width: rect.width }, windowConfig)
          if (dragIdx !== null && pt) {
            onChange(skyline.map((p, i) => (i === dragIdx ? { azimuth: pt.az, elevation: pt.el } : p)))
          } else {
            setHover(pt)
          }
        }}
        onPointerUp={() => setDragIdx(null)}
        onPointerCancel={() => setDragIdx(null)}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={(e) => {
          const near = findNearby(e.clientX, e.clientY)
          if (near >= 0) onChange(skyline.filter((_, i) => i !== near))
        }}
      />
      <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
        <span className="tiny muted">
          {hover
            ? `方位 ${hover.az.toFixed(1)}° · 仰角 ${Math.max(windowConfig.minElevation, hover.el).toFixed(1)}°`
            : `共 ${skyline.length} 个控制点`}
        </span>
        <button className="btn-ghost btn-sm" onClick={() => onChange([])} disabled={!skyline.length}>
          清空
        </button>
      </div>
      <p className="tiny muted" style={{ marginTop: 4, marginBottom: 0 }}>
        拖动控制点微调，双击删除。仰角 0° 是地平线，数值越大表示对面楼越高或越近。
      </p>

      {/* 距离释义：把“这个角度在几十/几百米外意味着多高”当场算给你看 */}
      {hover && Number.isFinite(parseFloat(ctxDist)) && Number.isFinite(parseFloat(ctxEye)) && (
        <div className="row tiny" style={{ marginTop: 8, gap: 8, alignItems: 'center' }}>
          <span className="muted">若它在</span>
          <input
            inputMode="numeric"
            value={ctxDist}
            onChange={(e) => setCtxDist(e.target.value)}
            style={{ width: 58, padding: '4px 8px', fontSize: 12 }}
          />{' '}
          <span className="muted">m 外（你所在</span>
          <input
            inputMode="numeric"
            value={ctxEye}
            onChange={(e) => setCtxEye(e.target.value)}
            style={{ width: 46, padding: '4px 8px', fontSize: 12 }}
          />{' '}
          <span className="muted">层），这个角度 ≈</span>
          <strong style={{ color: 'var(--accent)' }}>
            {Math.max(0, Math.round(impliedFloors(Math.max(windowConfig.minElevation, hover.el), parseFloat(ctxDist), parseFloat(ctxEye))))}
          </strong>{' '}
          <span className="muted">层</span>
        </div>
      )}
    </div>
  )
}
