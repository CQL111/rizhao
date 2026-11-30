import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppState } from '../state/useAppState'
import { enableOrientation, subscribeOrientation, supportsOrientation, type Orientation } from '../capture/orientation'
import { formatHM } from '../domain/time'
import { sampleDay } from '../domain/solar/annual'
import { sunPosition } from '../domain/solar/ephemeris'
import type { TimeSample } from '../domain/solar/daylight'

/* ============================================================
   极简实景（v1）
   ------------------------------------------------------------
   只做三件事：
     1. 相机实时画面里，叠加“你选的那一刻”的太阳位置；
     2. 叠加当天太阳轨迹，方便你四处转着找；
     3. 给个日期/时刻可拖、一个“对着太阳点一下校准”。
   判断“有没有被楼挡住”完全交给你的眼睛——画面里的楼是真的，
   太阳标记落在楼体上就是被挡、落在楼顶之上的天空就是有照。
   不建模楼、不画剪影、不算净空。
   ============================================================ */

const HFOV = 62 // 后置摄像头水平视场（粗估）
const VFOV = 47 // 垂直视场（粗估）
const W = 100 // 叠加层宽
const H = 133 // 叠加层高
const CX = 50
const CY = 66.5

/**
 * 把 (方位, 高度) 投影到屏幕坐标。
 * 水平：只关心左右朝向，按水平视场线性映射。
 * 垂直：采用“端平握持、天空压缩进半屏”的映射——地平线在屏幕中线，天顶在屏幕顶，
 *       所以**任意高度角的太阳都能在画面里看到**，用户只需左右转手机去找它，无需抬头。
 * relAz 仍用于判断是否在水平视野内、以及给左右箭头。
 */
function project(az: number, alt: number, heading: number, pitch: number) {
  const relAz = ((az - heading + 540) % 360) - 180
  const relAlt = alt - pitch
  const x = CX + (relAz / (HFOV / 2)) * 50
  // alt 0°→中线 CY；alt 90°→屏幕顶 0。向下留一点给地平线以下。
  const y = CY - Math.max(-8, Math.min(90, alt)) * (CY / 90)
  return {
    x,
    y,
    relAz,
    relAlt,
    visible: Math.abs(relAz) < HFOV / 2,
  }
}

/** 当天太阳采样中离给定时刻最近的一个。 */
function nearest(samples: TimeSample[], hour: number): TimeSample | null {
  if (!samples.length) return null
  let best = samples[0]
  for (const s of samples) if (Math.abs(s.wallHour - hour) < Math.abs(best.wallHour - hour)) best = s
  return best
}

/** 把“距离最近的正午”提前/推后，切换夏至/春分/冬至这类日期。 */
const PRESETS: { label: string; m: number; d: number }[] = [
  { label: '冬至', m: 11, d: 22 },
  { label: '大寒', m: 0, d: 20 },
  { label: '春分', m: 2, d: 20 },
  { label: '夏至', m: 5, d: 21 },
]

export function LiveView({ state }: { state: AppState }) {
  const { geo, tz } = state
  const year = new Date().getFullYear()

  const [dateM, setDateM] = useState(11)
  const [dateD, setDateD] = useState(22)
  const [preset, setPreset] = useState('冬至')

  // 该日期的全天太阳采样（只依赖坐标/时区/日期，与楼无关）
  const samples = useMemo(
    () => sampleDay(year, dateM, dateD, geo, tz, 1),
    [year, dateM, dateD, geo, tz],
  )

  // 时刻（单一来源）+ 播放
  const [hour, setHour] = useState(10.5)
  const [isNow, setIsNow] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1.5) // 每个“游戏小时”消耗的真实秒数（越小越快）
  const hourRef = useRef(10.5)

  const commitHour = (h: number) => {
    hourRef.current = h
    setHour(h)
  }

  // 当天白昼区间（日出→日落），作为播放范围
  const daylight = useMemo(() => {
    let rise: number | null = null
    let set: number | null = null
    for (const s of samples) {
      if (s.altitudeDeg > 0) {
        if (rise === null) rise = s.wallHour
        set = s.wallHour
      }
    }
    return { rise: rise ?? 6, set: set ?? 18 }
  }, [samples])

  const effHour = hour
  const sun = nearest(samples, effHour)

  // 当天日出/日落点：轨迹两端，用于在画面上标注“太阳从哪升起、从哪落下”
  const sunEvents = useMemo(() => {
    const above = samples.filter((s) => s.altitudeDeg > 0)
    if (!above.length) return null
    const first = above[0]
    const last = above[above.length - 1]
    return {
      sunrise: { azimuth: first.azimuthDeg, altitude: first.altitudeDeg, hour: first.wallHour },
      sunset: { azimuth: last.azimuthDeg, altitude: last.altitudeDeg, hour: last.wallHour },
    }
  }, [samples])

  // “现在”模式：跟随真实时间（每 15 秒刷新）
  useEffect(() => {
    if (!isNow) return
    const tick = () => commitHour(currentHour(tz))
    tick()
    const id = setInterval(tick, 15000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNow, tz])

  // 播放：手机姿势不变，太阳自己沿当天轨迹走（到日落自动停）
  useEffect(() => {
    if (!playing) return
    if (hourRef.current < daylight.rise || hourRef.current >= daylight.set) commitHour(daylight.rise)
    let raf = 0
    let last = performance.now()
    const step = (t: number) => {
      const dt = t - last
      last = t
      const nh = hourRef.current + dt / 1000 / speed
      if (nh >= daylight.set) {
        commitHour(daylight.set)
        setPlaying(false)
        return
      }
      commitHour(nh)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, daylight])

  const startPlay = () => {
    setIsNow(false)
    setPlaying(true)
  }
  const togglePlay = () => {
    if (playing) setPlaying(false)
    else startPlay()
  }

  // 传感器
  const [orientOn, setOrientOn] = useState(false)
  const [orient, setOrient] = useState<Orientation>({ heading: null, pitch: 0, roll: 0, absolute: false })
  const haveSensor = orientOn && orient.heading !== null
  const [manualYaw, setManualYaw] = useState(180)

  // 只用水平朝向：把手机端平、左右转着找太阳即可，不要求抬头/俯仰。
  const [headingOffset, setHeadingOffset] = useState(0)

  const rawHeading = haveSensor ? (orient.heading as number) : manualYaw
  const heading = ((rawHeading + headingOffset) % 360 + 360) % 360
  // 端平握持，视线俯仰按 0 处理：太阳在画面里的高度由它的真实高度角决定（超出就贴边提示）
  const pitch = 0

  useEffect(() => {
    if (!orientOn) return
    return subscribeOrientation(setOrient)
  }, [orientOn])

  // 是否处在微信/QQ/支付宝等“内置浏览器”（对摄像头最不友好）
  const inApp = isInAppBrowser()

  // 相机
  const videoRef = useRef<HTMLVideoElement>(null)
  const [camOn, setCamOn] = useState(false)
  const [camErr, setCamErr] = useState<string | null>(null)

  const startCamera = async () => {
    setCamErr(null)
    // 1) 浏览器根本不提供 getUserMedia（多半是 http；或老浏览器）
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamErr(
        !window.isSecureContext
          ? '当前是非安全来源（http）。浏览器只在 https（或 localhost）下开放摄像头。请改用线上 https 地址打开。'
          : '此浏览器不支持调用摄像头。请换用较新的 Chrome / Safari。',
      )
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCamOn(true)
      }
    } catch (e) {
      setCamErr(describeCameraError(e, inApp))
    }
  }

  const stopCamera = () => {
    const v = videoRef.current
    const s = v?.srcObject as MediaStream | null
    s?.getTracks().forEach((t) => t.stop())
    if (v) v.srcObject = null
    setCamOn(false)
  }

  useEffect(() => stopCamera, [])

  const toggleOrientation = async () => {
    if (orientOn) return setOrientOn(false)
    const ok = await enableOrientation()
    setOrientOn(ok)
    if (!ok) setCamErr('方向传感器不可用或被拒绝，改用“手动朝向”拖动')
  }

  /** 校准：用户把手机水平转到对准真实太阳的方位 → 一次性对齐水平朝向。 */
  const calibrateWithSun = () => {
    const nowPos = sunPosition(Date.now(), geo)
    const raw = haveSensor ? (orient.heading as number) : manualYaw
    setHeadingOffset(((nowPos.azimuthDeg - raw) % 360 + 360) % 360)
  }

  const sunProj = sun ? project(sun.azimuthDeg, sun.altitudeDeg, heading, pitch) : null
  // 当天轨迹只依赖采样与相机姿态，memo 化避免播放时每帧重算
  const trailSegs = useMemo(() => buildTrail(samples, heading, pitch), [samples, heading, pitch])

  return (
    <div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', aspectRatio: '3 / 4', background: '#05080f' }}>
          <video
            ref={videoRef}
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: camOn ? 'block' : 'none' }}
          />

          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            {/* 中央准星：校准和“当前视线中心”都靠它 */}
            <line x1={CX - 2} y1={CY} x2={CX + 2} y2={CY} stroke="rgba(255,255,255,0.5)" strokeWidth={0.4} />
            <line x1={CX} y1={CY - 2} x2={CX} y2={CY + 2} stroke="rgba(255,255,255,0.5)" strokeWidth={0.4} />

            {/* 当天太阳轨迹：落在视野内的连续段，淡色 */}
            {trailSegs.map((seg, i) => (
              <polyline key={i} points={seg} fill="none" stroke="rgba(255,183,3,0.45)" strokeWidth={1} strokeLinecap="round" />
            ))}

            {/* 日出 / 日落点标注：在画面内就用小三角+文字，不在画面内就在边缘给方向 */}
            {sunEvents && (
              <SunEventsOverlay sunrise={sunEvents.sunrise} sunset={sunEvents.sunset} heading={heading} />
            )}

            {/* 太阳标记 */}
            {sunProj && sunProj.visible && sun && (
              <>
                <circle cx={sunProj.x} cy={sunProj.y} r={5} fill="rgba(255,224,138,0.30)" />
                <circle cx={sunProj.x} cy={sunProj.y} r={2.8} fill="#ffe08a" stroke="#fff" strokeWidth={0.3} />
              </>
            )}
          </svg>

          {/* 太阳不在画面里：边缘箭头指方向 */}
          {sunProj && sun && !sunProj.visible && sun.altitudeDeg > 0 && (
            <EdgeArrow proj={sunProj} sunAz={sun.azimuthDeg} />
          )}

          {/* 顶部：日期 · 时刻 */}
          <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', justifyContent: 'space-between', pointerEvents: 'none' }}>
            <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>{preset}·{dateM + 1}/{dateD}</span>
            <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>
              {formatHM(effHour)} {isNow ? '· 现在' : ''}
            </span>
          </div>

          {/* 视线方位条：告诉你“现在正对哪个方向”，以及太阳在哪个方向 */}
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              right: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              pointerEvents: 'none',
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
              <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>
                视角 {compassLabel(heading)} {Math.round(heading)}°
              </span>
              {sun && sun.altitudeDeg > 0 && (
                <span className="pill" style={{ background: 'rgba(11,16,32,0.72)', color: sunProj?.visible ? '#ffe08a' : '#9aa4c0' }}>
                  太阳 {compassLabel(sun.azimuthDeg)} {Math.round(sun.azimuthDeg)}° · 高 {Math.round(sun.altitudeDeg)}°
                </span>
              )}
            </div>
            {sunEvents && sun && (
              <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <span className="pill" style={{ background: 'rgba(11,16,32,0.72)', color: '#ffd9a8' }}>
                  🌅 日出 {compassLabel(sunEvents.sunrise.azimuth)} · {formatHM(sunEvents.sunrise.hour)}
                </span>
                <span className="pill" style={{ background: 'rgba(11,16,32,0.72)', color: '#ffb48a' }}>
                  🌇 日落 {compassLabel(sunEvents.sunset.azimuth)} · {formatHM(sunEvents.sunset.hour)}
                </span>
              </div>
            )}
          </div>

          {!camOn && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <span className="tiny muted center">打开摄像头，举起来对着阳台/窗外</span>
              <button className="btn-sm btn-primary" style={{ width: 'auto' }} onClick={startCamera}>
                打开摄像头
              </button>
            </div>
          )}
        </div>
      </div>

      {camErr && (
        <div className="disclaimer" style={{ marginBottom: 12 }}>
          <div style={{ marginBottom: 8 }}>{camErr}</div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn-sm btn-primary" style={{ width: 'auto' }} onClick={startCamera}>
              再试一次
            </button>
            <button
              className="btn-sm btn-ghost"
              style={{ width: 'auto' }}
              onClick={async () => {
                try {
                  const st = await navigator.permissions?.query({ name: 'camera' as PermissionName })
                  setCamErr(`摄像头权限状态：${st?.state ?? '未知'}（若为 denied，请在浏览器站点设置里手动允许）`)
                } catch {
                  setCamErr('此浏览器不支持查询权限状态；请到浏览器“站点设置 → 摄像头”里允许本网站。')
                }
              }}
            >
              查权限状态
            </button>
            <button className="btn-sm btn-ghost" style={{ width: 'auto' }} onClick={() => setCamErr(null)}>
              关闭提示
            </button>
          </div>
        </div>
      )}

      {/* 怎么用 */}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h3 style={{ margin: 0 }}>怎么看</h3>
          <span className={`pill ${haveSensor ? 'lit' : ''}`}>{haveSensor ? '传感器已开' : '手动模拟'}</span>
        </div>
        <p className="small" style={{ margin: '8px 0 0' }}>
          画面里的楼是真的。把太阳标记和真实的楼一起看到——<b>标记落在楼体上 = 被挡</b>，
          <b>落在楼顶之上的天空 = 有照</b>。拖动时间，太阳标记会沿轨迹移动。
        </p>
      </div>

      {/* 日期 */}
      <div className="card">
        <div className="row wrap" style={{ gap: 6 }}>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              className="btn-sm"
              style={{
                width: 'auto',
                background: preset === p.label ? 'var(--accent)' : 'var(--panel-2)',
                color: preset === p.label ? '#1a1200' : 'var(--text)',
                borderColor: preset === p.label ? 'transparent' : 'var(--line)',
              }}
              onClick={() => {
                setPreset(p.label)
                setDateM(p.m)
                setDateD(p.d)
                setIsNow(false)
                // 切到新日期：时间归零，随后由播放逻辑自动跳到该日日出，从头播完
                commitHour(0)
                setPlaying(true)
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 时刻：一键播放，手机不动、太阳自己走 */}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>时刻</h3>
          <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
            {formatHM(effHour)} {isNow ? <span className="tiny muted">现在</span> : null}
          </span>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <button className="btn-primary" style={{ width: 'auto', flex: '1 1 auto' }} onClick={togglePlay}>
            {playing ? '⏸ 暂停' : '▶ 一键播放（太阳自己走）'}
          </button>
          <button
            className="btn-sm btn-ghost"
            style={{ width: 'auto' }}
            onClick={() => {
              setPlaying(false)
              setHour(currentHour(tz))
              hourRef.current = currentHour(tz)
              setIsNow(true)
            }}
          >
            回到现在
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={24}
          step={0.05}
          value={effHour}
          onChange={(e) => {
            setPlaying(false)
            setIsNow(false)
            commitHour(Number(e.target.value))
          }}
          style={{ padding: 0, background: 'transparent', border: 'none', marginTop: 10 }}
        />

        <div className="row wrap" style={{ gap: 8, marginTop: 8, justifyContent: 'space-between' }}>
          <span className="tiny muted">
            白昼 {formatHM(daylight.rise)}–{formatHM(daylight.set)} · 太阳 方位{' '}
            {sun ? sun.azimuthDeg.toFixed(0) : '—'}° / 高度 {sun ? sun.altitudeDeg.toFixed(1) : '—'}°
          </span>
          <span className="row" style={{ gap: 6 }}>
            <span className="tiny muted">速度</span>
            {[
              { label: '慢', v: 3 },
              { label: '中', v: 1.5 },
              { label: '快', v: 0.6 },
            ].map((o) => (
              <button
                key={o.label}
                className="btn-sm"
                style={{
                  width: 'auto',
                  padding: '3px 8px',
                  background: speed === o.v ? 'var(--accent)' : 'var(--panel-2)',
                  color: speed === o.v ? '#1a1200' : 'var(--text)',
                  borderColor: speed === o.v ? 'transparent' : 'var(--line)',
                }}
                onClick={() => setSpeed(o.v)}
              >
                {o.label}
              </button>
            ))}
          </span>
        </div>
        <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
          点“一键播放”：把手机举稳别动，时间会从日出自动走到日落，太阳标记沿轨迹移动——看它在哪一刻压到楼顶之下。
        </p>
      </div>

      {/* 校准 + 传感器 */}
      <div className="card">
        <h3>对准</h3>
        <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn-sm btn-primary" style={{ width: 'auto' }} onClick={calibrateWithSun} disabled={!sun}>
            手机中心对准真实太阳，点此校准
          </button>
          {camOn && (
            <button className="btn-sm btn-ghost" style={{ width: 'auto' }} onClick={stopCamera}>
              关闭摄像头
            </button>
          )}
          <button
            className={`btn-sm ${orientOn ? 'btn-ghost' : 'btn-ghost'}`}
            style={{ width: 'auto' }}
            onClick={toggleOrientation}
            disabled={!supportsOrientation()}
          >
            {orientOn ? '关闭传感器' : '启用传感器'}
          </button>
        </div>
        <p className="tiny muted" style={{ marginTop: 8, marginBottom: 0 }}>
          把手机<b>水平</b>转到对准此刻真实太阳所在的方位（不用抬头），再点“校准”——之后左右转手机就能在画面里找到太阳。
          阴天看不到太阳时，可跳过：直接目测楼顶和标记的相对位置也行。
        </p>
        {headingOffset !== 0 && (
          <p className="tiny" style={{ marginTop: 6, marginBottom: 0, color: 'var(--accent-2)' }}>
            已校准：方位偏移 {headingOffset.toFixed(1)}°
            <button
              className="btn-ghost btn-sm"
              style={{ width: 'auto', marginLeft: 8, padding: '1px 8px' }}
              onClick={() => setHeadingOffset(0)}
            >
              复位
            </button>
          </p>
        )}

        {!haveSensor && (
          <>
            <div style={{ marginTop: 12 }}>
              <label>手动朝向：{Math.round(manualYaw)}°（左右拖动找太阳）</label>
              <input
                type="range"
                min={0}
                max={359}
                value={manualYaw}
                onChange={(e) => setManualYaw(Number(e.target.value))}
                style={{ padding: 0, background: 'transparent', border: 'none' }}
              />
            </div>
            <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
              只用水平朝向即可：左右拖动找到太阳方位。手机端平握持，不需要抬头。真机建议“启用传感器”自动跟踪朝向。
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- 小部件 ---------- */

/** 太阳不在画面里时，只在左/右边缘提示“往哪个方向转”去找它。 */
function EdgeArrow({ proj, sunAz }: { proj: { relAz: number; relAlt: number }; sunAz: number }) {
  const right = proj.relAz > 0
  const tooHigh = Math.abs(proj.relAz) <= HFOV / 2 && proj.relAlt > VFOV / 2
  const label = tooHigh ? '太阳在画面更高处' : `${right ? '右转' : '左转'} ${Math.abs(proj.relAz).toFixed(0)}° · 太阳在${compassLabel(sunAz)}`
  return (
    <div
      style={{
        position: 'absolute',
        left: right ? undefined : '5%',
        right: right ? '5%' : undefined,
        top: tooHigh ? '8%' : '50%',
        transform: 'translate(0, -50%)',
        pointerEvents: 'none',
        textAlign: right ? 'right' : 'left',
        color: '#ffe08a',
        fontWeight: 700,
        textShadow: '0 1px 4px rgba(0,0,0,0.9)',
        maxWidth: '46%',
      }}
    >
      <div style={{ fontSize: 24, lineHeight: 1 }}>{tooHigh ? '☀↑' : right ? '→' : '←'}</div>
      <div className="tiny" style={{ whiteSpace: 'normal', lineHeight: 1.3 }}>
        {label}
      </div>
    </div>
  )
}

/** 罗盘方位角 → 中文方向，如 135° → “东南”。 */
function compassLabel(az: number): string {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
  return dirs[Math.round((((az % 360) + 360) % 360) / 45) % 8]
}

/**
 * 日出/日落点标注：在水平视野内就画一个带文字的三角（↑/↓ 表示升落），
 * 落在画面左/右侧外时，在对应边缘画一个小标记 + 方向文字，提示“往这边看能看到它升起/落下”。
 */
function SunEventsOverlay({
  sunrise,
  sunset,
  heading,
}: {
  sunrise: { azimuth: number; altitude: number }
  sunset: { azimuth: number; altitude: number }
  heading: number
}) {
  const items: { tag: '日出' | '日落'; color: string; az: number; alt: number }[] = [
    { tag: '日出', color: '#ffd9a8', az: sunrise.azimuth, alt: sunrise.altitude },
    { tag: '日落', color: '#ffb48a', az: sunset.azimuth, alt: sunset.altitude },
  ]
  return (
    <g fontFamily="-apple-system, PingFang SC, sans-serif">
      {items.map((it) => {
        const p = project(it.az, it.alt, heading, 0)
        const inView = Math.abs(p.relAz) < HFOV / 2
        if (inView) {
          return (
            <g key={it.tag}>
              <circle cx={p.x} cy={p.y} r={1.6} fill={it.color} stroke="#0b1020" strokeWidth={0.4} />
              <text
                x={p.x}
                y={p.y - 2.6}
                fill={it.color}
                fontSize={3.4}
                fontWeight={700}
                textAnchor="middle"
                style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 0.5 }}
              >
                {it.tag === '日出' ? '↑日出' : '↓日落'}
              </text>
            </g>
          )
        }
        // 不在视野：贴到左/右边缘
        const right = p.relAz > 0
        const x = right ? W - 4 : 4
        return (
          <text
            key={it.tag}
            x={x}
            y={26 + (it.tag === '日落' ? 8 : 0)}
            fill={it.color}
            fontSize={3.6}
            fontWeight={700}
            textAnchor={right ? 'end' : 'start'}
            style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 0.5 }}
          >
            {it.tag === '日出' ? '↑日出' : '↓日落'} {right ? '→' : '←'}
          </text>
        )
      })}
    </g>
  )
}

/* ---------- 纯函数 ---------- */

/** 判断是否在微信/QQ/支付宝/微博/钉钉等内置浏览器里。 */
function isInAppBrowser(): boolean {
  const ua = navigator.userAgent.toLowerCase()
  if (/micromessenger|weibo|alipay|dingtalk|miniprogram/.test(ua)) return true
  // QQ 内置浏览器（原文含 " QQ/"）
  return /\sqq\//.test(ua)
}

/** 把 getUserMedia 的各种错误翻译成中文可操作提示。 */
function describeCameraError(e: unknown, inApp: boolean): string {
  const name = e instanceof DOMException ? e.name : ''
  const inAppHint = inApp
    ? '检测到你在微信/QQ 等内置浏览器里——这类浏览器常直接禁用摄像头，请点右上角“在浏览器打开”，用 Safari / Chrome 访问。'
    : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      // 正是用户看到的 "not allowed by the user agent or the platform in the current context"
      return [
        '摄像头权限被拒绝。常见原因与处理：',
        '• 之前点了“不允许”——回到地址栏左侧的🔒/站点设置里把“摄像头”改成允许，再点下方“再试一次”；',
        '• iPhone 系统层面：设置 → Safari → 摄像头，选“允许”；',
        '• 桌面测试若无摄像头/被占用，也会报这个。',
        '（不影响其它页面：观测点/当日/全年/分析版都不需要摄像头。）',
        ...(inApp ? [inAppHint] : []),
      ].join('\n')
    case 'NotFoundError':
    case 'OverconstrainedError':
      return '没找到可用摄像头。可能这台设备没有摄像头，或被其它应用占用。不影响其它页面。'
    case 'NotReadableError':
      return '摄像头被其它应用占用（比如正在视频通话）。关掉占用它的程序后重试。'
    default:
      return `无法打开摄像头：${e instanceof Error ? e.message : String(e)}`
  }
}

function currentHour(tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date())
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h + m / 60
}

/** 当天轨迹：只保留落在当前视野、地平线以上的连续段。 */
function buildTrail(samples: TimeSample[], heading: number, pitch: number): string[] {
  const segs: string[] = []
  let cur: string[] = []
  const flush = () => {
    if (cur.length > 1) segs.push(cur.join(' '))
    cur = []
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
    cur.push(`${Math.min(W + 6, Math.max(-6, p.x)).toFixed(1)},${p.y.toFixed(1)}`)
  }
  flush()
  return segs
}
