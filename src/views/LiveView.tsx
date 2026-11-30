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

/** 把 (方位, 高度) 投影到屏幕坐标；relAz/relAlt 是相对手机视线中心的偏差。 */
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

  // 时刻
  const [liveHour, setLiveHour] = useState(() => currentHour(tz))
  const [isNow, setIsNow] = useState(false)
  const [pick, setPick] = useState(10.5)
  const effHour = isNow ? liveHour : pick
  const sun = nearest(samples, effHour)

  useEffect(() => {
    if (!isNow) return
    const id = setInterval(() => setLiveHour(currentHour(tz)), 15000)
    return () => clearInterval(id)
  }, [isNow, tz])

  // 传感器
  const [orientOn, setOrientOn] = useState(false)
  const [orient, setOrient] = useState<Orientation>({ heading: null, pitch: 0, roll: 0, absolute: false })
  const haveSensor = orientOn && orient.heading !== null
  const [manualYaw, setManualYaw] = useState(180)
  const [manualPitch, setManualPitch] = useState(0)

  // 校准偏移：把“手机读数”对齐到“真实方位/俯仰”。对太阳点一下可一次性归零。
  const [headingOffset, setHeadingOffset] = useState(0)
  const [pitchOffset, setPitchOffset] = useState(0)

  const rawHeading = haveSensor ? (orient.heading as number) : manualYaw
  const rawPitch = haveSensor ? orient.pitch : manualPitch
  const heading = ((rawHeading + headingOffset) % 360 + 360) % 360
  const pitch = rawPitch + pitchOffset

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
    if (!ok) setCamErr('方向传感器不可用或被拒绝，改用“手动朝向/俯仰”模拟')
  }

  /** 校准：用户把手机中心（小准星）对准此刻天上真实的太阳 → 一次性对齐。 */
  const calibrateWithSun = () => {
    const nowPos = sunPosition(Date.now(), geo)
    const trueAz = nowPos.azimuthDeg
    const trueAlt = nowPos.altitudeDeg
    const raw = haveSensor ? (orient.heading as number) : manualYaw
    setHeadingOffset(((trueAz - raw) % 360 + 360) % 360)
    const rawP = haveSensor ? orient.pitch : manualPitch
    setPitchOffset(trueAlt - rawP)
  }

  const sunProj = sun ? project(sun.azimuthDeg, sun.altitudeDeg, heading, pitch) : null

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
            {buildTrail(samples, heading, pitch).map((seg, i) => (
              <polyline key={i} points={seg} fill="none" stroke="rgba(255,183,3,0.45)" strokeWidth={1} strokeLinecap="round" />
            ))}

            {/* 太阳标记 */}
            {sunProj && sunProj.visible && sun && (
              <>
                <circle cx={sunProj.x} cy={sunProj.y} r={5} fill="rgba(255,224,138,0.30)" />
                <circle cx={sunProj.x} cy={sunProj.y} r={2.8} fill="#ffe08a" stroke="#fff" strokeWidth={0.3} />
              </>
            )}
          </svg>

          {/* 太阳不在画面里：边缘箭头指方向 */}
          {sunProj && sun && !sunProj.visible && sun.altitudeDeg > 0 && <EdgeArrow proj={sunProj} />}

          {/* 顶部：日期 · 时刻 */}
          <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', justifyContent: 'space-between', pointerEvents: 'none' }}>
            <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>{preset}·{dateM + 1}/{dateD}</span>
            <span className="pill" style={{ background: 'rgba(11,16,32,0.72)' }}>
              {formatHM(effHour)} {isNow ? '· 现在' : ''}
            </span>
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
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 时刻 */}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>时刻</h3>
          <button
            className="btn-sm btn-ghost"
            style={{ width: 'auto', padding: '3px 10px' }}
            onClick={() => {
              setLiveHour(currentHour(tz))
              setIsNow(true)
            }}
            disabled={isNow}
          >
            现在
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <span className="mono" style={{ fontSize: 18, fontWeight: 700, minWidth: 58 }}>
            {formatHM(effHour)}
          </span>
          <input
            type="range"
            min={0}
            max={24}
            step={0.25}
            value={isNow ? liveHour : pick}
            onChange={(e) => {
              setIsNow(false)
              setPick(Number(e.target.value))
            }}
            style={{ padding: 0, background: 'transparent', border: 'none' }}
          />
        </div>
        <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
          {sun ? `此刻太阳 方位 ${sun.azimuthDeg.toFixed(0)}° · 高度 ${sun.altitudeDeg.toFixed(1)}°` : '该时刻无太阳数据'}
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
          把手机屏幕上那根小准星对准此刻天上真实的太阳，再点“校准”——偏移会一次性归零，之后标记就贴着真实太阳走。
          阴天看不到太阳时，可跳过：直接目测楼顶和标记的相对位置也行。
        </p>
        {(headingOffset !== 0 || pitchOffset !== 0) && (
          <p className="tiny" style={{ marginTop: 6, marginBottom: 0, color: 'var(--accent-2)' }}>
            已校准：方位偏移 {headingOffset.toFixed(1)}° · 俯仰偏移 {pitchOffset.toFixed(1)}°
            <button
              className="btn-ghost btn-sm"
              style={{ width: 'auto', marginLeft: 8, padding: '1px 8px' }}
              onClick={() => {
                setHeadingOffset(0)
                setPitchOffset(0)
              }}
            >
              复位
            </button>
          </p>
        )}

        {!haveSensor && (
          <>
            <div style={{ marginTop: 12 }}>
              <label>手动朝向：{Math.round(manualYaw)}°</label>
              <input
                type="range"
                min={0}
                max={359}
                value={manualYaw}
                onChange={(e) => setManualYaw(Number(e.target.value))}
                style={{ padding: 0, background: 'transparent', border: 'none' }}
              />
            </div>
            <div>
              <label>手动俯仰：{Math.round(manualPitch)}°</label>
              <input
                type="range"
                min={-10}
                max={85}
                value={manualPitch}
                onChange={(e) => setManualPitch(Number(e.target.value))}
                style={{ padding: 0, background: 'transparent', border: 'none' }}
              />
            </div>
            <p className="tiny muted" style={{ marginTop: 6, marginBottom: 0 }}>
              没有传感器（或在这台电脑上预览）时，用这两个滑块模拟“举手机”。真机建议“启用传感器”。
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- 小部件 ---------- */

function EdgeArrow({ proj }: { proj: { x: number; y: number; relAz: number; relAlt: number } }) {
  const up = proj.relAlt > 0
  const vertical = Math.abs(proj.relAlt) / (VFOV / 2) >= Math.abs(proj.relAz) / (HFOV / 2)
  const arrow = vertical ? (up ? '↑' : '↓') : proj.relAz > 0 ? '→' : '←'
  const label = vertical
    ? `${up ? '抬头' : '低头'} ${Math.abs(proj.relAlt).toFixed(0)}°`
    : `${proj.relAz > 0 ? '右转' : '左转'} ${Math.abs(proj.relAz).toFixed(0)}°`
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
      <div className="tiny" style={{ whiteSpace: 'nowrap' }}>
        {label}
      </div>
    </div>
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
