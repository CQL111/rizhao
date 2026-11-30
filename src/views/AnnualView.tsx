import { useMemo } from 'react'
import type { AppState } from '../state/useAppState'
import { useAnnualResult } from '../state/useAppState'
import { CanvasBox } from '../components/CanvasBox'
import { drawHeatmap } from '../render/heatmap'
import { formatMinutes } from '../domain/time'

export function AnnualView({ state }: { state: AppState }) {
  const { geo, tz, skyline } = state
  const year = new Date().getFullYear()
  const result = useAnnualResult(geo, tz, skyline, year)

  const worst = useMemo(() => {
    // 找出日均日照最少的月份
    let mi = 0
    for (let i = 1; i < 12; i++) if (result.monthlyAvg[i] < result.monthlyAvg[mi]) mi = i
    return mi
  }, [result])

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{year} 全年日照</h2>
          <span className="pill">{tz.split('/')[1] ?? tz}</span>
        </div>
        <p className="tiny muted">每行是一天，每列是一个小时。橙色越连贯，说明该时段采光越稳定。</p>
        <CanvasBox deps={[result, geo, tz, skyline]} draw={(canvas) => drawHeatmap(canvas, result)} />
      </div>

      <div className="card">
        <div className="stat-grid">
          <div className="stat">
            <div className="k">全年日均日照</div>
            <div className="v mono">
              {formatMinutes(result.yearAvg)}
            </div>
          </div>
          <div className="stat">
            <div className="k">最差月份</div>
            <div className="v mono">
              {worst + 1}月 <small>{formatMinutes(result.monthlyAvg[worst])}/日</small>
            </div>
          </div>
        </div>
        <div className="divider" />
        <div className="row wrap" style={{ gap: 8 }}>
          {result.monthlyAvg.map((m, i) => (
            <div key={i} className="pill" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '6px 10px' }}>
              <span className="tiny muted">{i + 1}月</span>
              <span className="mono" style={{ fontWeight: 700 }}>
                {(m / 60).toFixed(1)}h
              </span>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ marginTop: 10, marginBottom: 0 }}>
          买房看采光，重点看“最差月份”（北方多为 12 月~1 月）。全年最暗的月份决定了冬天屋里冷不冷、亮不亮。
        </p>
      </div>
    </div>
  )
}
