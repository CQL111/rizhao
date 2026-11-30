import { useMemo, useRef, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { useDayResult } from '../state/useAppState'
import { CanvasBox } from '../components/CanvasBox'
import { drawTimeline, xToHour, type TimelineLayout } from '../render/timeline'
import { stateAt } from '../domain/solar/daylight'
import { formatHM, formatMinutes } from '../domain/time'
import type { SunlightState } from '../domain/solar/daylight'

const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']

export function TimelineView({ state }: { state: AppState }) {
  const { geo, tz, date, setDate, skyline, showDemo } = state
  const { samples, result, band } = useDayResult(geo, tz, date, skyline)
  const layoutRef = useRef<TimelineLayout | null>(null)
  const [cursor, setCursor] = useState<number | null>(null)

  const viewHour = cursor ?? result.sunriseHour ?? 12
  const sample = useMemo(() => {
    if (!samples.length) return null
    const h = cursor ?? result.solarNoonHour ?? 12
    let best = samples[0]
    for (const s of samples) if (Math.abs(s.wallHour - h) < Math.abs(best.wallHour - h)) best = s
    return best
  }, [samples, cursor, result.solarNoonHour])

  const sampleState: SunlightState | null = sample ? stateAt(sample, skyline) : null

  const dateObj = new Date(date.year, date.month0, date.day)
  const dayOfYear = Math.floor((dateObj.getTime() - new Date(date.year, 0, 0).getTime()) / 86400000)

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h2 style={{ margin: 0 }}>当日日照</h2>
          <span className="tiny muted">
            {date.year}年{date.month0 + 1}月{date.day}日 · 第 {dayOfYear} 天
          </span>
        </div>

        <div className="row wrap" style={{ gap: 6, margin: '10px 0' }}>
          {MONTHS.map((m, i) => (
            <button
              key={m}
              className="btn-sm"
              style={{
                width: 'auto',
                padding: '5px 9px',
                background: date.month0 === i ? 'var(--accent)' : 'var(--panel-2)',
                color: date.month0 === i ? '#1a1200' : 'var(--text)',
                borderColor: date.month0 === i ? 'transparent' : 'var(--line)',
              }}
              onClick={() => setDate({ ...date, month0: i, day: Math.min(date.day, new Date(date.year, i + 1, 0).getDate()) })}
            >
              {m}月
            </button>
          ))}
        </div>
        <div className="tiny muted" style={{ marginBottom: 6 }}>
          <span className="pill" style={{ marginRight: 6 }}>冬至 12/22</span>
          <button className="btn-sm btn-ghost" style={{ width: 'auto', padding: '2px 8px' }} onClick={() => setDate({ year: date.year, month0: 11, day: 22 })}>
            跳到冬至
          </button>
          <button className="btn-sm btn-ghost" style={{ width: 'auto', padding: '2px 8px', marginLeft: 4 }} onClick={() => setDate({ year: date.year, month0: 0, day: 20 })}>
            大寒 1/20
          </button>
          <button className="btn-sm btn-ghost" style={{ width: 'auto', padding: '2px 8px', marginLeft: 4 }} onClick={() => setDate({ year: date.year, month0: 5, day: 21 })}>
            夏至
          </button>
        </div>

        <CanvasBox
          deps={[samples, result, viewHour, cursor, geo, tz, date, skyline]}
          draw={(canvas) => {
            layoutRef.current = drawTimeline(canvas, samples, result.states, viewHour)
          }}
          onTap={(clientX, canvas) => {
            const h = xToHour(clientX, canvas, layoutRef.current)
            setCursor(h)
          }}
        />
        <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
          橙色 = 有直射光；灰 = 被对面楼/遮挡物挡住；深蓝 = 夜间。点彩带可看任意时刻。
        </p>
      </div>

      <div className="card">
        <div className="stat-grid">
          <div className="stat">
            <div className="k">总日照时长</div>
            <div className="v mono">
              {formatMinutes(result.totalMinutes)}
              {band[0] !== band[1] && (
                <small>
                  {' '}（{formatMinutes(band[0])}–{formatMinutes(band[1])}）
                </small>
              )}
            </div>
          </div>
          <div className="stat">
            <div className="k">连续最长</div>
            <div className="v mono">{formatMinutes(result.longestMinutes)}</div>
          </div>
          <div className="stat">
            <div className="k">上午 / 下午</div>
            <div className="v mono" style={{ fontSize: 16 }}>
              {formatMinutes(result.amMinutes)} / {formatMinutes(result.pmMinutes)}
            </div>
          </div>
          <div className="stat">
            <div className="k">日照区间</div>
            <div className="v mono" style={{ fontSize: 14 }}>
              {result.intervals.length
                ? result.intervals.map((iv) => `${formatHM(iv.startHour)}–${formatHM(iv.endHour)}`).join(' / ')
                : '无'}
            </div>
          </div>
        </div>

        <div className="divider" />
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="tiny muted">
            日出 {result.sunriseHour !== null ? formatHM(result.sunriseHour) : '—'} · 正午太阳高度{' '}
            {result.solarNoonAltitude !== null ? `${result.solarNoonAltitude.toFixed(1)}°` : '—'} · 日落{' '}
            {result.sunsetHour !== null ? formatHM(result.sunsetHour) : '—'}
          </span>
        </div>

        {sample && (
          <div className="tiny" style={{ marginTop: 8, color: 'var(--accent-2)' }}>
            {formatHM(sample.wallHour)}：太阳 方位 {sample.azimuthDeg.toFixed(0)}° / 高度{' '}
            {sample.altitudeDeg.toFixed(1)}° →{' '}
            {sampleState === 'lit' ? '有直射' : sampleState === 'blocked' ? '被遮挡' : '夜间'}
            {cursor !== null && (
              <button
                className="btn-ghost btn-sm"
                style={{ width: 'auto', marginLeft: 8, padding: '1px 8px' }}
                onClick={() => setCursor(null)}
              >
                清除
              </button>
            )}
          </div>
        )}

        {!skyline.length && (
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn-sm btn-ghost grow" onClick={showDemo}>
              还没录入遮挡剖面，点此载入示例
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
