import { useMemo, useRef, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { useOverlayArcs, useLiveSun } from '../state/useAppState'
import { CanvasBox } from '../components/CanvasBox'
import { drawOverlay, hitTestOverlay, type ChartLayout } from '../render/overlay'
import { stateAt } from '../domain/solar/daylight'
import { elevationAt } from '../domain/skyline/model'
import { PRESET_AZIMUTH, PRESET_LABEL, type CapturePreset } from '../domain/skyline/capture'
import { formatHM } from '../domain/time'
import { wallParts } from '../domain/time'

const PRESETS = Object.keys(PRESET_AZIMUTH) as CapturePreset[]

export function OverlayView({ state }: { state: AppState }) {
  const { geo, tz, skyline, setSkyline, window2, setCenterAzimuth, setSpanAzimuth, showDemo } = state
  const year = new Date().getFullYear()
  const arcs = useOverlayArcs(geo, tz, skyline, year)
  const live = useLiveSun(geo)
  const [focus, setFocus] = useState<{ azimuth: number; elev: number } | null>(null)
  const layoutRef = useRef<ChartLayout | null>(null)

  const liveState = useMemo(() => stateAt(live, skyline), [live, skyline])
  const parts = wallParts(live.nowMs, tz)
  const wallHour = parts.hour + parts.minute / 60 + parts.second / 3600

  const currentSun = { azimuth: live.azimuthDeg, altitude: live.altitudeDeg, state: liveState }

  // 当前时刻该方位的天际线（判断为什么亮/不亮）
  const skyAtSun = elevationAt(skyline, live.azimuthDeg)

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>天空剖面 & 太阳轨迹</h2>
          <span className={`pill ${liveState === 'lit' ? 'lit' : liveState === 'night' ? 'night' : 'blocked'}`}>
            {liveState === 'lit' ? '有直射光' : liveState === 'night' ? '夜间' : '被遮挡'}
          </span>
        </div>

        <CanvasBox
          deps={[skyline, window2, arcs, currentSun, geo, tz]}
          draw={(canvas) => {
            const L = drawOverlay(canvas, {
              skyline,
              window: window2,
              arcs,
              currentSun,
            })
            layoutRef.current = L
          }}
          onTap={(clientX, canvas) => {
            const L = layoutRef.current
            if (!L) return
            const r = hitTestOverlay(clientX, canvas, L, window2, skyline)
            setFocus(r)
          }}
        />

        <div className="row wrap" style={{ marginTop: 8, gap: 12 }}>
          {arcs.map((a, i) => (
            <span key={a.label} className="tiny muted">
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 3,
                  background: i === 1 ? '#ffd166' : i === 0 ? '#ff9f1c' : '#4cc9f0',
                  marginRight: 4,
                  verticalAlign: 'middle',
                }}
              />
              {a.label}
            </span>
          ))}
          <span className="tiny muted">· 点击图可查该方位天际线高度</span>
        </div>

        {focus && (
          <div className="tiny" style={{ marginTop: 6, color: 'var(--accent-2)' }}>
            方位 {focus.azimuth.toFixed(0)}°：此处天际线仰角 {focus.elev.toFixed(1)}°
          </div>
        )}
      </div>

      <div className="card">
        <h3>此刻的太阳</h3>
        <div className="stat-grid">
          <div className="stat">
            <div className="k">时钟 {tz.split('/')[1] ?? tz}</div>
            <div className="v mono">{formatHM(wallHour)}</div>
          </div>
          <div className="stat">
            <div className="k">太阳高度角 / 方位角</div>
            <div className="v mono" style={{ fontSize: 16 }}>
              {live.altitudeDeg.toFixed(1)}° / {live.azimuthDeg.toFixed(0)}°
            </div>
          </div>
          <div className="stat">
            <div className="k">该方位天际线仰角</div>
            <div className="v mono" style={{ fontSize: 16 }}>
              {skyAtSun.toFixed(1)}°
            </div>
          </div>
          <div className="stat">
            <div className="k">结论</div>
            <div className="v" style={{ fontSize: 16, color: liveState === 'lit' ? 'var(--lit-soft)' : 'var(--muted)' }}>
              {liveState === 'lit'
                ? '阳光可达'
                : liveState === 'night'
                  ? '太阳在地平线下'
                  : `差 ${Math.max(0, skyAtSun - live.altitudeDeg).toFixed(1)}° 翻过楼顶`}
            </div>
          </div>
        </div>
        <p className="tiny muted" style={{ marginTop: 8, marginBottom: 0 }}>
          “太阳轨迹”是把全天太阳位置投射到这块天空剖面上。轨迹压在剖面下方＝被挡，在上方＝有直射。
        </p>
      </div>

      <div className="card">
        <h3>调整观测窗口</h3>
        <label>窗外朝向（面板中心）</label>
        <select value={String(window2.centerAzimuth)} onChange={(e) => setCenterAzimuth(Number(e.target.value))}>
          {PRESETS.map((p) => (
            <option key={p} value={String(PRESET_AZIMUTH[p])}>
              {PRESET_LABEL[p]}（{PRESET_AZIMUTH[p]}°）
            </option>
          ))}
          {!Object.values(PRESET_AZIMUTH).includes(window2.centerAzimuth) && (
            <option value={String(window2.centerAzimuth)}>{window2.centerAzimuth}°</option>
          )}
        </select>
        <label style={{ marginTop: 10 }}>
          方位视野宽度：{window2.spanAzimuth}°
        </label>
        <input
          type="range"
          min={40}
          max={200}
          step={10}
          value={window2.spanAzimuth}
          onChange={(e) => setSpanAzimuth(Number(e.target.value))}
          style={{ padding: 0, background: 'transparent', border: 'none' }}
        />
        <div className="row" style={{ marginTop: 6, gap: 8 }}>
          <button className="btn-sm btn-ghost grow" onClick={showDemo}>
            重新载入示例剖面
          </button>
          <button className="btn-sm btn-danger btn-sm" style={{ width: 'auto' }} onClick={() => setSkyline([])}>
            清空剖面
          </button>
        </div>
      </div>
    </div>
  )
}
