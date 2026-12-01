import { useMemo } from 'react'
import { useAppState } from './state/useAppState'
import { SetupView } from './views/SetupView'
import { OverlayView } from './views/OverlayView'
import { TimelineView } from './views/TimelineView'
import { AnnualView } from './views/AnnualView'
import { LiveView } from './views/LiveView'
import { AnalysisView } from './views/AnalysisView'
import { DecisionView } from './views/DecisionView'
import { SkylineEditor } from './components/SkylineEditor'
import type { TabKey } from './state/useAppState'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'decision', label: '决策' },
  { key: 'setup', label: '观测点' },
  { key: 'overlay', label: '天空/轨迹' },
  { key: 'timeline', label: '当日' },
  { key: 'annual', label: '全年' },
  { key: 'live', label: '实景' },
  { key: 'analysis', label: '分析' },
]

export default function App() {
  const state = useAppState()
  const { tab, setTab } = state

  return (
    <div className="app">
      <header style={{ marginBottom: 12 }}>
        <h1>☀️ 日照模拟器</h1>
        <p className="small" style={{ margin: 0 }}>
          输入观测点、勾出周围楼的楼顶轮廓，模拟一年里阳光能照到你家多久。
        </p>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'setup' && (
        <>
          <SetupView state={state} />
          <SkylineSection state={state} />
        </>
      )}
      {tab === 'overlay' && <OverlayView state={state} />}
      {tab === 'timeline' && <TimelineView state={state} />}
      {tab === 'annual' && <AnnualView state={state} />}
      {tab === 'live' && <LiveView state={state} />}
      {tab === 'analysis' && <AnalysisView state={state} />}
      {tab === 'decision' && <DecisionView state={state} />}

      <footer style={{ marginTop: 18 }} className="center">
        <span className="tiny muted">
          结果基于你录入的遮挡剖面近似计算 · 照片/数据仅保存在本机
        </span>
      </footer>
    </div>
  )
}

/** 观测点页底部的“天空剖面录入”。 */
function SkylineSection({ state }: { state: ReturnType<typeof useAppState> }) {
  const { skyline, setSkyline, window2, setCenterAzimuth, setSpanAzimuth } = state
  const presets = useMemo(
    () => [
      { az: 180, label: '南' },
      { az: 135, label: '东南' },
      { az: 225, label: '西南' },
      { az: 90, label: '东' },
      { az: 270, label: '西' },
      { az: 0, label: '北' },
    ],
    [],
  )

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>天空剖面（楼顶轮廓）</h2>
        <span className="tiny muted">{skyline.length} 个点</span>
      </div>
      <p className="tiny muted">站在窗前看出去的防线。先在下面选主要朝向，再在图里点出楼顶轮廓。</p>

      <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
        {presets.map((p) => (
          <button
            key={p.label}
            className="btn-sm"
            style={{
              width: 'auto',
              background: window2.centerAzimuth === p.az ? 'var(--accent)' : 'var(--panel-2)',
              color: window2.centerAzimuth === p.az ? '#1a1200' : 'var(--text)',
              borderColor: window2.centerAzimuth === p.az ? 'transparent' : 'var(--line)',
            }}
            onClick={() => setCenterAzimuth(p.az)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <label>方位视野宽度：{window2.spanAzimuth}°</label>
      <input
        type="range"
        min={40}
        max={200}
        step={10}
        value={window2.spanAzimuth}
        onChange={(e) => setSpanAzimuth(Number(e.target.value))}
        style={{ padding: 0, background: 'transparent', border: 'none', marginBottom: 10 }}
      />

      <SkylineEditor skyline={skyline} onChange={setSkyline} windowConfig={window2} />
    </div>
  )
}
