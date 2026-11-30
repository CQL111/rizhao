import { useEffect, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { PRESET_AZIMUTH, PRESET_LABEL, type CapturePreset } from '../domain/skyline/capture'
import { elevationForBuilding, impliedFloors } from '../domain/skyline/estimate'
import { geolocationSupport, getPosition, isInAppBrowser } from '../capture/geolocation'

const PRESETS = Object.keys(PRESET_AZIMUTH) as CapturePreset[]

export function SetupView({ state }: { state: AppState }) {
  const { geo, setGeo, tz, setTz, showDemo, skyline, setSkyline } = state
  const [lat, setLat] = useState(String(geo.lat))
  const [lon, setLon] = useState(String(geo.lon))
  const [geoNote, setGeoNote] = useState<{ kind: 'ok' | 'err' | 'loading'; text: string } | null>(null)

  const [floors, setFloors] = useState('30')
  const [distance, setDistance] = useState('50')
  const [eyeFloor, setEyeFloor] = useState('10')
  const [estDir, setEstDir] = useState<CapturePreset>('S')

  useEffect(() => setLat(String(geo.lat)), [geo.lat])
  useEffect(() => setLon(String(geo.lon)), [geo.lon])

  const applyGeo = () => {
    const la = parseFloat(lat)
    const lo = parseFloat(lon)
    if (Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) {
      setGeo({ lat: la, lon: lo })
    }
  }

  /** 自动定位：先检查支持/安全上下文，再请求；失败给出可读原因。 */
  const locate = async () => {
    const support = geolocationSupport()
    if (!support.ok) {
      setGeoNote({ kind: 'err', text: support.reason ?? '无法定位' })
      return
    }
    setGeoNote({ kind: 'loading', text: '正在获取你的位置…' })
    try {
      const fix = await getPosition()
      setLat(String(fix.lat))
      setLon(String(fix.lon))
      setGeo({ lat: fix.lat, lon: fix.lon })
      setGeoNote({
        kind: 'ok',
        text: `已自动定位（精度约 ${Math.round(fix.accuracy)} 米）`,
      })
    } catch (e) {
      setGeoNote({ kind: 'err', text: e instanceof Error ? e.message : String(e) })
    }
  }

  // 首次进入观测点页时自动尝试定位一次（不打扰：失败仅给提示，可手动填）
  useEffect(() => {
    const support = geolocationSupport()
    if (support.ok) void locate()
    else if (isInAppBrowser() || !window.isSecureContext) {
      // 在明显打不开定位的环境里也提前告知，用户不会对着“没反应的按钮”干等
      setGeoNote({ kind: 'err', text: support.reason ?? '' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const f = parseFloat(floors)
  const d = parseFloat(distance)
  const ef = parseFloat(eyeFloor)
  const validEstimate = Number.isFinite(f) && Number.isFinite(d) && Number.isFinite(ef)
  const estElev = validEstimate ? elevationForBuilding(f, d, ef) : NaN
  // 对同一个距离，要挡住“当前估算角度”需要几层——用来直观说明“远处楼要很高才挡得住”
  const floorsForSame = validEstimate ? impliedFloors(Math.max(0, estElev), d, ef) : NaN

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>观测点坐标</h2>
          <button className="btn-sm btn-ghost" onClick={showDemo}>
            载入示例
          </button>
        </div>
        <div className="grid2">
          <div className="field">
            <label>纬度</label>
            <input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} onBlur={applyGeo} />
          </div>
          <div className="field">
            <label>经度</label>
            <input inputMode="decimal" value={lon} onChange={(e) => setLon(e.target.value)} onBlur={applyGeo} />
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn-sm btn-ghost" onClick={locate} disabled={geoNote?.kind === 'loading'}>
            {geoNote?.kind === 'loading' ? '定位中…' : '📍 自动定位'}
          </button>
          <button className="btn-sm btn-primary" onClick={applyGeo}>
            应用坐标
          </button>
        </div>
        {geoNote && (
          <div
            className="tiny"
            style={{
              marginTop: 8,
              whiteSpace: 'pre-line',
              lineHeight: 1.6,
              color:
                geoNote.kind === 'ok' ? 'var(--ok)' : geoNote.kind === 'err' ? '#ffd9a8' : 'var(--accent-2)',
              background: geoNote.kind === 'err' ? 'rgba(255,183,3,0.08)' : 'transparent',
              border: geoNote.kind === 'err' ? '1px solid rgba(255,183,3,0.25)' : 'none',
              borderRadius: 10,
              padding: geoNote.kind === 'err' ? '8px 10px' : 0,
            }}
          >
            {geoNote.text}
          </div>
        )}
        <div className="field" style={{ marginTop: 12 }}>
          <label>时区（决定“几点”的换算）</label>
          <select value={tz} onChange={(e) => setTz(e.target.value)}>
            <option value="Asia/Shanghai">Asia/Shanghai（北京时间）</option>
            <option value="Asia/Urumqi">Asia/Urumqi（新疆）</option>
            <option value="Asia/Hong_Kong">Asia/Hong_Kong</option>
            <option value="Asia/Taipei">Asia/Taipei</option>
            <option value="Asia/Tokyo">Asia/Tokyo</option>
            <option value="Europe/London">Europe/London</option>
            <option value="UTC">UTC</option>
          </select>
        </div>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          坐标可从任意地图 App 复制。钟表时间与真太阳时差约十几分钟，已按所选时区换算。
        </p>
      </div>

      <div className="card">
        <h2>没带量角器？用楼层和距离估楼顶仰角</h2>
        <p className="tiny muted">按“层高 3m、你的视高 = 所在楼层×3m+1.5m”估算，再点一下加入剖面。</p>
        <div className="grid2">
          <div className="field">
            <label>对面楼层数</label>
            <input inputMode="numeric" value={floors} onChange={(e) => setFloors(e.target.value)} />
          </div>
          <div className="field">
            <label>水平距离（米）</label>
            <input inputMode="numeric" value={distance} onChange={(e) => setDistance(e.target.value)} />
          </div>
        </div>
        <div className="grid2">
          <div className="field">
            <label>你所在楼层</label>
            <input inputMode="numeric" value={eyeFloor} onChange={(e) => setEyeFloor(e.target.value)} />
          </div>
          <div className="field">
            <label>方位</label>
            <select value={estDir} onChange={(e) => setEstDir(e.target.value as CapturePreset)}>
              {PRESETS.map((p) => (
                <option key={p} value={p}>
                  {PRESET_LABEL[p]}（{PRESET_AZIMUTH[p]}°）
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
          <div className="stat grow">
            <div className="k">估算楼顶仰角</div>
            <div className="v mono">{validEstimate ? `${Math.max(0, estElev).toFixed(1)}°` : '—'}</div>
          </div>
          <button
            className="btn-sm btn-primary"
            style={{ width: 'auto' }}
            disabled={!validEstimate}
            onClick={() => {
              const el = Math.max(0, elevationForBuilding(f, d, ef))
              setSkyline([...skyline, { azimuth: PRESET_AZIMUTH[estDir], elevation: el }])
            }}
          >
            + 加入剖面
          </button>
        </div>
        {validEstimate && (
          <p className="tiny muted" style={{ marginTop: 8, marginBottom: 0 }}>
            当前剖面共 {skyline.length} 个点。建议再补 2~4 个点勾出楼顶两侧轮廓。
          </p>
        )}
        {validEstimate && (
          <div className="disclaimer" style={{ marginTop: 10 }}>
            <strong>你看的是“角度”，不是距离。</strong> 同样 {d}m 外，要挡到 {Math.max(0, estElev).toFixed(1)}° 这么高，
            得有约 <strong>{Math.round(floorsForSame)} 层</strong>。远楼因为“看起来矮”，往往只挡得住冬天本来就低的太阳——
            所以远处楼更靠谱的量法，是<b>直接抬头把手机对准它的楼顶</b>（去“实景”页量），别靠猜距离。
          </div>
        )}
      </div>
    </div>
  )
}
