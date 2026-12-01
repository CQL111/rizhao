import { useMemo, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { useDayResult } from '../state/useAppState'
import { opennessScore, peakObstruction } from '../domain/decision/openness'
import { floorLightPatch } from '../domain/decision/lightPatch'
import { EIGHT_DIRS, dirName, throughVerdict } from '../domain/decision/through'
import { impliedFloors } from '../domain/skyline/estimate'
import { formatMinutes } from '../domain/time'

/** 室内光斑侧视示意（SVG）。坐标固定，尺寸按房间进深等比缩放。 */
function LightPatchDiagram({
  sunAlt,
  sill,
  head,
  roomDepth,
}: {
  sunAlt: number
  sill: number
  head: number
  roomDepth: number
}) {
  const W = 320
  const H = 190
  const wallX = 46
  const groundY = 138
  const plotRight = W - 16
  const plotW = plotRight - wallX
  const depth = Math.max(2, roomDepth)
  const pxPerM = plotW / depth
  const roomTopY = 26

  const patch = floorLightPatch(sunAlt, sill, head)
  const headY = groundY - head * pxPerM * 0.62 // 纵向略压缩，避免窗太高出界
  const sillY = groundY - sill * pxPerM * 0.62

  const clampX = (m: number) => wallX + Math.min(depth, Math.max(0, m)) * pxPerM
  const farX = patch ? clampX(patch.farDepth) : wallX
  const nearX = patch ? clampX(patch.nearDepth) : wallX
  const hasLight = !!patch && sunAlt > 1 && farX > nearX + 1
  const cutByRoom = patch ? patch.farDepth >= depth - 0.01 : false

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {/* 房间轮廓 */}
      <path d={`M ${wallX} ${roomTopY} L ${plotRight} ${roomTopY} L ${plotRight} ${groundY} L ${wallX} ${groundY}`} fill="none" stroke="#2a3350" strokeWidth={1.5} />
      {/* 地面 */}
      <line x1={wallX} y1={groundY} x2={plotRight} y2={groundY} stroke="#55618a" strokeWidth={1.5} />
      {/* 窗户（在左墙） */}
      <line x1={wallX} y1={sillY} x2={wallX} y2={headY} stroke="#4cc9f0" strokeWidth={4} />
      {/* 房间进深尺寸线 */}
      <line x1={wallX} y1={H - 10} x2={plotRight} y2={H - 10} stroke="#3a4666" strokeWidth={0.8} />
      <text x={(wallX + plotRight) / 2} y={H - 2} fill="#6b7799" fontSize={9} textAnchor="middle">
        房间进深 {depth}m
      </text>

      {/* 光斑 */}
      {hasLight && (
        <>
          <rect x={nearX} y={groundY - 3} width={Math.max(0, farX - nearX)} height={6} fill="#ffb703" />
          {/* 两条光线 */}
          <line x1={wallX} y1={headY} x2={farX} y2={groundY} stroke="#ffd166" strokeWidth={1} strokeDasharray="4 2" opacity={0.9} />
          <line x1={wallX} y1={sillY} x2={nearX} y2={groundY} stroke="#ffd166" strokeWidth={1} strokeDasharray="4 2" opacity={0.9} />
          {/* 深度标注，放在光斑右侧空处 */}
          <text x={Math.min(farX + 6, plotRight - 2)} y={groundY - 10} fill="#ffd166" fontSize={10} fontWeight={700} textAnchor={cutByRoom ? 'end' : 'start'}>
            {cutByRoom ? `照满全屋 ${depth}m` : `照进 ${patch!.farDepth.toFixed(1)}m`}
          </text>
        </>
      )}

      {/* 窗台/窗头标签放在房间右上角图例区，避免压图 */}
      <text x={plotRight} y={roomTopY - 4} fill="#4cc9f0" fontSize={9} textAnchor="end">
        窗台 {sill}m · 窗头 {head}m
      </text>

      {/* 太阳角度弧 + 文字（右上空白） */}
      <path
        d={`M ${W - 70} ${H - 26} A 26 26 0 0 0 ${W - 70 - 26 * Math.cos((Math.max(0, sunAlt) * Math.PI) / 180)} ${H - 26 - 26 * Math.sin((Math.max(0, sunAlt) * Math.PI) / 180)}`}
        fill="none"
        stroke="#ff9f1c"
        strokeWidth={1}
      />
      <text x={W - 70} y={H - 30} fill="#ff9f1c" fontSize={10} textAnchor="end">
        ☀ {Math.round(sunAlt)}°
      </text>

      {/* 窗外/屋内 */}
      <text x={8} y={groundY - 4} fill="#6b7799" fontSize={9}>
        窗
      </text>
      <text x={plotRight} y={groundY - 4} fill="#6b7799" fontSize={9} textAnchor="end">
        屋内→
      </text>
    </svg>
  )
}

export function DecisionView({ state }: { state: AppState }) {
  const { geo, tz, skyline, date } = state
  const { result } = useDayResult(geo, tz, date, skyline)

  const openness = useMemo(() => opennessScore(skyline), [skyline])
  const peak = useMemo(() => peakObstruction(skyline), [skyline])

  // 窗参数（室内光斑）
  const [sill, setSill] = useState('0.9')
  const [head, setHead] = useState('2.1')
  const [roomDepth, setRoomDepth] = useState('4.5')
  const [eyeFloor, setEyeFloor] = useState('10')
  // 该日正午/当前所选时刻的太阳高度（默认正午，最能代表“最深阳光”用低角度时最直观）
  const [altQuick, setAltQuick] = useState<'noon' | 'winter-low'>('noon')
  const sunAlt =
    altQuick === 'noon'
      ? result.solarNoonAltitude ?? 0
      : // 冬天低角度：取上午 9 点附近（试一个“斜阳”场景）
        (() => {
          // 用当天 9:00 的高度粗略代表低角度阳光
          return Math.max(5, (result.solarNoonAltitude ?? 30) * 0.45)
        })()
  const p = floorLightPatch(sunAlt, parseFloat(sill), parseFloat(head), parseFloat(roomDepth))

  // 通透（多窗）
  const [windows, setWindows] = useState<number[]>([180])
  const through = useMemo(() => throughVerdict(windows), [windows])
  const toggleWindow = (az: number) =>
    setWindows((prev) => (prev.includes(az) ? prev.filter((x) => x !== az) : [...prev, az]))

  // 楼距反推：角度 + 楼层 → 需要多远的楼才这么高（此处用“若楼高 33 层，需要多远”演示）
  const peakElev = peak ? peak.elevation : 0
  const distForHeight = (() => {
    // 反推：楼顶仰角 peakElev、假设对面楼 33 层（100m），求距离
    // hover 简化：给出“在 50m 外，这个角度≈几层”
    const floors50 = impliedFloors(peakElev, 50, parseFloat(eyeFloor) || 10)
    return floors50
  })()

  const totalLabel = formatMinutes(result.totalMinutes)

  return (
    <div>
      <div className="card">
        <h2 style={{ margin: '0 0 4px' }}>买房决策一览</h2>
        <p className="tiny muted" style={{ margin: 0 }}>综合你录入的窗外剖面，看采光、视野、通透、阳光进深。</p>
      </div>

      {/* 四张评估卡 */}
      <div className="stat-grid">
        <div className="stat">
          <div className="k">当日采光（{date.month0 + 1}/{date.day}）</div>
          <div className="v mono">{totalLabel}</div>
          <div className="tiny muted">连续最长 {formatMinutes(result.longestMinutes)}</div>
        </div>
        <div className={`stat`}>
          <div className="k">视野开阔度</div>
          <div className="v mono" style={{ color: openness ? 'var(--lit-soft)' : 'var(--muted)' }}>
            {openness ? `${Math.round(openness.score * 100)}%` : '—'}
          </div>
          <div className="tiny muted">{openness ? openness.label : '先录入楼顶轮廓'}</div>
        </div>
        <div className="stat">
          <div className="k">南北通透</div>
          <div className="v" style={{ fontSize: 16, color: through.through ? 'var(--ok)' : 'var(--muted)' }}>
            {through.through ? '基本通透' : '未对穿'}
          </div>
          <div className="tiny muted">{through.label}</div>
        </div>
        <div className="stat">
          <div className="k">最高遮挡</div>
          <div className="v mono" style={{ fontSize: 16 }}>
            {peak ? `${Math.round(peak.elevation)}°` : '—'}
          </div>
          <div className="tiny muted">{peak ? `在${dirName(peak.azimuth)}方向` : '无数据'}</div>
        </div>
      </div>

      {/* 室内光斑 */}
      <div className="card">
        <h3>冬天的阳光，能照进屋里多深？</h3>
        <div className="row" style={{ gap: 6, margin: '8px 0' }}>
          <button
            className="btn-sm"
            style={{ width: 'auto', background: altQuick === 'noon' ? 'var(--accent)' : 'var(--panel-2)', color: altQuick === 'noon' ? '#1a1200' : 'var(--text)', borderColor: altQuick === 'noon' ? 'transparent' : 'var(--line)' }}
            onClick={() => setAltQuick('noon')}
          >
            正午（{result.solarNoonAltitude ? `${Math.round(result.solarNoonAltitude)}°` : '—'}）
          </button>
          <button
            className="btn-sm"
            style={{ width: 'auto', background: altQuick === 'winter-low' ? 'var(--accent)' : 'var(--panel-2)', color: altQuick === 'winter-low' ? '#1a1200' : 'var(--text)', borderColor: altQuick === 'winter-low' ? 'transparent' : 'var(--line)' }}
            onClick={() => setAltQuick('winter-low')}
          >
            斜阳（约 {Math.round(Math.max(5, (result.solarNoonAltitude ?? 30) * 0.45))}°）
          </button>
        </div>
        <LightPatchDiagram sunAlt={sunAlt} sill={parseFloat(sill) || 0.9} head={parseFloat(head) || 2.1} roomDepth={parseFloat(roomDepth) || 4.5} />
        {p ? (
          <p className="small" style={{ marginTop: 8, marginBottom: 0 }}>
            地面光斑落在离窗 <b>{p.nearDepth.toFixed(1)}–{p.farDepth.toFixed(1)} 米</b>，最远照进 <b>{p.farDepth.toFixed(1)} 米</b>。
            {p.farDepth < 1.2 ? '正午阳光主要停在窗边。' : '阳光能深入房间，采光较好。'}
          </p>
        ) : (
          <p className="tiny muted" style={{ marginTop: 8 }}>太阳高度过低，阳光几乎贴地，难以照入。</p>
        )}
        <div className="grid2" style={{ marginTop: 8 }}>
          <div className="field">
            <label>窗台高（米）</label>
            <input inputMode="decimal" value={sill} onChange={(e) => setSill(e.target.value)} />
          </div>
          <div className="field">
            <label>窗头高（米）</label>
            <input inputMode="decimal" value={head} onChange={(e) => setHead(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>房间进深（米）</label>
          <input inputMode="decimal" value={roomDepth} onChange={(e) => setRoomDepth(e.target.value)} />
        </div>
      </div>

      {/* 南北通透 */}
      <div className="card">
        <h3>南北通透</h3>
        <p className="tiny muted" style={{ marginTop: 6 }}>勾选这房子有窗/阳台的朝向，判断能不能形成穿堂风。</p>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {EIGHT_DIRS.map((d) => {
            const on = windows.includes(d.az)
            return (
              <button
                key={d.az}
                className="btn-sm"
                style={{
                  width: 'auto',
                  padding: '5px 10px',
                  background: on ? 'var(--accent-2)' : 'var(--panel-2)',
                  color: on ? '#04121a' : 'var(--text)',
                  borderColor: on ? 'transparent' : 'var(--line)',
                }}
                onClick={() => toggleWindow(d.az)}
              >
                {d.name}
              </button>
            )
          })}
        </div>
        <p className="small" style={{ marginTop: 10, marginBottom: 0, color: through.through ? 'var(--ok)' : 'var(--muted)' }}>
          {through.through ? '✅ ' : 'ℹ️ '}
          {through.label}
          {through.pair && `（夹角 ${Math.round(through.oppositionDeg)}°）`}
        </p>
      </div>

      {/* 楼距/楼高提示 */}
      <div className="card">
        <h3>对面楼有多高？</h3>
        {peak ? (
          <p className="small" style={{ margin: 0 }}>
            最高遮挡在<b>{dirName(peak.azimuth)}</b>方向，仰角约 <b>{Math.round(peakElev)}°</b>。
            若它在 50 米外，这个角度约相当于 <b>{Math.round(distForHeight)} 层</b>楼。
            （在“观测点”页改楼层/距离可精确估算。）
          </p>
        ) : (
          <p className="tiny muted" style={{ margin: 0 }}>暂无遮挡数据。去“观测点”录入楼顶轮廓。</p>
        )}
        <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
          <label>你所在楼层（用于估算）</label>
          <input inputMode="numeric" value={eyeFloor} onChange={(e) => setEyeFloor(e.target.value)} />
        </div>
      </div>

      {!skyline.length && (
        <div className="disclaimer">
          还没有遮挡剖面。先到「观测点」页点几个楼顶点，或在“天空/轨迹”页用示例体验，决策数据才有意义。
        </div>
      )}

      <p className="tiny muted center" style={{ marginTop: 4 }}>
        评估基于录入的遮挡剖面近似计算，仅供决策参考。
      </p>
    </div>
  )
}
