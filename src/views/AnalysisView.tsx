import { useMemo, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { useDayResult } from '../state/useAppState'
import { formatHM } from '../domain/time'
import { stateAt } from '../domain/solar/daylight'
import type { TimeSample } from '../domain/solar/daylight'
import { elevationAt } from '../domain/skyline/model'
import type { SkylinePoint } from '../domain/skyline/model'

/* ============================================================
   分析版实景：在“极简版”的太阳位置之上，额外把你录入的楼顶剖面
   叠进画面，逐时刻给出“被挡/有照、差几度”。适合想算清楚的人。
   与极简版（LiveView）共享同一套太阳采样与投影常量。
   ============================================================ */

const HFOV = 62
const VFOV = 47
const W = 100
const H = 133
const CX = 50
const CY = 66.5
const QUICK_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]

const norm = (az: number) => ((az % 360) + 360) % 360

function project(az: number, alt: number, heading: number, pitch: number) {
  const relAz = ((az - heading + 540) % 360) - 180
  const relAlt = alt - pitch
  return {
    x: CX + (relAz / (HFOV / 2)) * 50,
    y: CY - (relAlt / (VFOV / 2)) * CY,
    relAz,
    relAlt,
    visible: Math.abs(relAz) < HFOV / 2 && Math.abs(relAlt) < VFOV / 2,
  }
}

function nearest(samples: TimeSample[], hour: number): TimeSample | null {
  if (!samples.length) return null
  let best = samples[0]
  for (const s of samples) if (Math.abs(s.wallHour - hour) < Math.abs(best.wallHour - hour)) best = s
  return best
}

export function AnalysisView({ state }: { state: AppState }) {
  const { geo, tz, skyline } = state
  const { samples } = useDayResult(geo, tz, state.date, skyline)
  const [heading, setHeading] = useState(180)
  const [pitch, setPitch] = useState(15)
  const [hour, setHour] = useState(10.5)

  const sun = useMemo(() => nearest(samples, hour), [samples, hour])
  const sunProj = sun ? project(sun.azimuthDeg, sun.altitudeDeg, heading, pitch) : null
  const sunState = sun ? stateAt(sun, skyline) : null
  const skyAt = sun ? elevationAt(skyline, sun.azimuthDeg) : 0
  const shortBy = sun ? Math.max(0, skyAt - sun.altitudeDeg) : 0

  return (
    <div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', aspectRatio: '3 / 4', background: '#0a1120' }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            {/* 视平线 */}
            <line x1={0} y1={CY} x2={W} y2={CY} stroke="rgba(255,255,255,0.15)" strokeDasharray="2 2" strokeWidth={0.4} />

            {/* 楼体剪影（来自用户录入的剖面） */}
            <Silhouette skyline={skyline} heading={heading} pitch={pitch} />

            {/* 今天太阳轨迹（按有照/被挡分色） */}
            {trail(samples, heading, pitch, skyline).map((seg, i) => (
              <polyline
                key={i}
                points={seg.points}
                fill="none"
                stroke={seg.kind === 'lit' ? '#ffb703' : 'rgba(255,183,3,0.30)'}
                strokeWidth={seg.kind === 'lit' ? 1.3 : 0.9}
                strokeLinecap="round"
              />
            ))}

            {/* 净空标尺 + 太阳标记 */}
            {sunProj && sun && sun.altitudeDeg > 0 && (
              <Ruler proj={sunProj} skyEl={skyAt} heading={heading} pitch={pitch} lit={sunState === 'lit'} diff={skyAt - sun.altitudeDeg} />
            )}
            {sunProj && sunProj.visible && sun && <SunMark x={sunProj.x} y={sunProj.y} lit={sunState === 'lit'} />}
          </svg>

          {sunProj && sun && !sunProj.visible && sun.altitudeDeg > 0 && <EdgeArrow proj={sunProj} />}

          <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', justifyContent: 'space-between', pointerEvents: 'none' }}>
            <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>朝向 {Math.round(heading)}°</span>
            <span className={`pill ${sunState === 'lit' ? 'lit' : sunState === 'night' ? 'night' : 'blocked'}`}>
              {formatHM(hour)} · {sunState === 'lit' ? '阳光可达' : sunState === 'night' ? '夜间' : '被遮挡'}
            </span>
          </div>
        </div>
      </div>

      {/* 净空读卡 */}
      {sun && sun.altitudeDeg > 0 && (
        <div
          className="card"
          style={{
            borderColor: sunState === 'lit' ? 'rgba(6,214,160,0.5)' : 'rgba(239,71,111,0.5)',
            background: sunState === 'lit' ? 'rgba(6,214,160,0.08)' : 'rgba(239,71,111,0.08)',
          }}
        >
          <div className="row" style={{ gap: 10 }}>
            <span style={{ fontSize: 22 }}>{sunState === 'lit' ? '✅' : '⛔'}</span>
            <span className="grow" style={{ fontWeight: 700 }}>
              {sunState === 'lit' ? `翻过楼顶 ${(sun.altitudeDeg - skyAt).toFixed(1)}°，有直射` : `被楼顶挡下 ${shortBy.toFixed(1)}°`}
            </span>
            <span className="tiny muted">太阳 {sun.altitudeDeg.toFixed(1)}° · 楼顶 {skyAt.toFixed(1)}°</span>
          </div>
        </div>
      )}

      {/* 简短提示 */}
      {skyline.length === 0 && (
        <div className="disclaimer" style={{ marginBottom: 12 }}>
          还没录入楼顶剖面。分析版依赖你录入的“楼顶轮廓”才计算得出结果——去「观测点」页的“天空剖面”里点几个点，或先用“楼层+距离”估算。
        </div>
      )}

      {/* 快捷时刻 */}
      <div className="card">
        <h3>时刻</h3>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {QUICK_HOURS.map((h) => {
            const smp = nearest(samples, h)
            const st = smp ? stateAt(smp, skyline) : null
            const active = Math.abs(hour - h) < 0.25
            return (
              <button
                key={h}
                className="btn-sm"
                style={{
                  width: 'auto',
                  padding: '4px 9px',
                  background: active ? 'var(--accent)' : 'var(--panel-2)',
                  color: active ? '#1a1200' : 'var(--text)',
                  borderColor: active ? 'transparent' : 'var(--line)',
                }}
                onClick={() => setHour(h)}
              >
                {formatHM(h)}
                {st === 'lit' ? ' 🟧' : st === 'blocked' ? ' ⛔' : ''}
              </button>
            )
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <span className="mono" style={{ fontSize: 18, fontWeight: 700, minWidth: 58 }}>{formatHM(hour)}</span>
          <input type="range" min={0} max={24} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} style={{ padding: 0, background: 'transparent', border: 'none' }} />
        </div>
      </div>

      {/* 视角手动微调（这部分是“分析”用的，没有传感器也能摆到你想看的朝向） */}
      <div className="card">
        <h3>视角</h3>
        <div style={{ marginTop: 8 }}>
          <label>朝向：{Math.round(heading)}°</label>
          <input type="range" min={0} max={359} value={heading} onChange={(e) => setHeading(Number(e.target.value))} style={{ padding: 0, background: 'transparent', border: 'none' }} />
        </div>
        <div>
          <label>俯仰：{Math.round(pitch)}°</label>
          <input type="range" min={-10} max={85} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} style={{ padding: 0, background: 'transparent', border: 'none' }} />
        </div>
        <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
          分析版不接传感器，用这两个滑块把视角摆到你想核对的方位/仰角。真机实景请用「实景」页。
        </p>
      </div>
    </div>
  )
}

/* ---------- 组件 ---------- */

function Silhouette({ skyline, heading, pitch }: { skyline: SkylinePoint[]; heading: number; pitch: number }) {
  const steps = 28
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= steps; i++) {
    const az = norm(heading - HFOV / 2 + (i / steps) * HFOV)
    const el = Math.max(0, elevationAt(skyline, az))
    const p = project(az, el, heading, pitch)
    pts.push({ x: p.x, y: Math.min(H, Math.max(0, p.y)) })
  }
  if (!pts.length) return null
  const str = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  return (
    <>
      <polygon points={`${str} ${W},${H} 0,${H}`} fill="rgba(58,70,102,0.6)" stroke="rgba(159,176,216,0.8)" strokeWidth={0.5} />
      <polyline points={str} fill="none" stroke="#c7d0e6" strokeWidth={0.8} strokeLinejoin="round" />
    </>
  )
}

function SunMark({ x, y, lit }: { x: number; y: number; lit: boolean }) {
  if (lit) {
    return (
      <>
        <circle cx={x} cy={y} r={5} fill="rgba(255,224,138,0.28)" />
        <circle cx={x} cy={y} r={2.6} fill="#ffe08a" stroke="#fff" strokeWidth={0.3} />
      </>
    )
  }
  return (
    <>
      <circle cx={x} cy={y} r={3.2} fill="rgba(60,66,84,0.9)" stroke="#b8c0d6" strokeWidth={0.4} />
      <line x1={x - 2} y1={y - 2} x2={x + 2} y2={y + 2} stroke="#ef476f" strokeWidth={0.6} />
      <line x1={x + 2} y1={y - 2} x2={x - 2} y2={y + 2} stroke="#ef476f" strokeWidth={0.6} />
    </>
  )
}

function Ruler({
  proj,
  skyEl,
  heading,
  pitch,
  lit,
  diff,
}: {
  proj: { x: number; y: number; relAz: number; relAlt: number }
  skyEl: number
  heading: number
  pitch: number
  lit: boolean
  diff: number
}) {
  const roof = project(norm(heading + proj.relAz), skyEl, heading, pitch)
  const color = lit ? '#06d6a0' : '#ef476f'
  const x = Math.min(W - 2, Math.max(2, proj.x))
  const y1 = Math.min(H - 2, Math.max(2, proj.y + 3))
  const y2 = Math.min(H - 2, Math.max(2, roof.y))
  const text = lit ? `+${Math.abs(diff).toFixed(0)}°` : `-${Math.abs(diff).toFixed(0)}°`
  return (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke={color} strokeWidth={0.7} strokeDasharray="1.6 1.2" />
      <circle cx={x} cy={y2} r={0.9} fill={color} />
      <text x={x + 2.2} y={(y1 + y2) / 2} fill={color} fontSize={3.4} fontWeight={700} style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.7)', strokeWidth: 0.5 }}>
        {text}
      </text>
    </g>
  )
}

function EdgeArrow({ proj }: { proj: { relAz: number; relAlt: number } }) {
  const up = proj.relAlt > 0
  const vertical = Math.abs(proj.relAlt) / (VFOV / 2) >= Math.abs(proj.relAz) / (HFOV / 2)
  const arrow = vertical ? (up ? '↑' : '↓') : proj.relAz > 0 ? '→' : '←'
  const label = vertical ? `${up ? '抬头' : '低头'} ${Math.abs(proj.relAlt).toFixed(0)}°` : `${proj.relAz > 0 ? '右转' : '左转'} ${Math.abs(proj.relAz).toFixed(0)}°`
  return (
    <div
      style={{
        position: 'absolute',
        left: vertical ? '50%' : proj.relAz > 0 ? undefined : '8%',
        right: vertical ? undefined : proj.relAz > 0 ? '8%' : undefined,
        bottom: vertical ? (up ? undefined : '6%') : undefined,
        top: vertical ? (up ? '4%' : undefined) : '50%',
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        textAlign: 'center',
        color: '#ffe08a',
        fontWeight: 700,
        textShadow: '0 1px 4px rgba(0,0,0,0.9)',
      }}
    >
      <div style={{ fontSize: 24, lineHeight: 1 }}>{arrow}</div>
      <div className="tiny" style={{ whiteSpace: 'nowrap' }}>{label}</div>
    </div>
  )
}

/* ---------- 纯函数 ---------- */

function trail(samples: TimeSample[], heading: number, pitch: number, skyline: SkylinePoint[]): { points: string; kind: 'lit' | 'blocked' }[] {
  const segs: { points: string; kind: 'lit' | 'blocked' }[] = []
  let cur: string[] = []
  let kind: 'lit' | 'blocked' | null = null
  const flush = () => {
    if (cur.length > 1 && kind) segs.push({ points: cur.join(' '), kind })
    cur = []
    kind = null
  }
  for (const s of samples) {
    if (s.altitudeDeg <= 0) {
      flush()
      continue
    }
    const p = project(s.azimuthDeg, s.altitudeDeg, heading, pitch)
    if (Math.abs(p.relAz) > HFOV / 2 + 4 || p.y < -18 || p.y > H + 18) {
      flush()
      continue
    }
    const k = stateAt(s, skyline) === 'lit' ? 'lit' : 'blocked'
    if (kind !== null && k !== kind) flush()
    kind = k
    cur.push(`${Math.min(W + 6, Math.max(-6, p.x)).toFixed(1)},${p.y.toFixed(1)}`)
  }
  flush()
  return segs
}
