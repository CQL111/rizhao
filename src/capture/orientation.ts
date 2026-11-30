/**
 * 设备方向传感器封装（iOS/Android 差异较大）。
 * 返回罗盘朝向（正北 0、顺时针）与俯仰/横滚（度）。
 * 必须在用户手势里调用 requestPermission()（iOS 13+）。
 */

export interface Orientation {
  heading: number | null // 度，正北 0、顺时针；null 表示不可用
  pitch: number // 度，正 = 抬头向上
  roll: number // 度
  absolute: boolean
}

type Handler = (o: Orientation) => void

interface IOSDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number
  webkitCompassAccuracy?: number
}

let attached = false
const handlers = new Set<Handler>()

function onOrient(e: DeviceOrientationEvent) {
  const ev = e as IOSDeviceOrientationEvent
  const alpha = e.alpha
  const beta = e.beta ?? 0
  const gamma = e.gamma ?? 0

  // 俯仰：beta>0 时手机低头看地面为 +? 习惯上我们想要“抬头为正”
  // 设备平放（屏幕朝上且竖直对准地平线）约 beta=0；相机朝正前方时 beta≈90
  // 这里把“相机视线仰角”近似为 beta-90（抬头为正）
  const pitch = beta - 90
  const roll = gamma

  let heading: number | null = null
  let absolute = false
  if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
    heading = ev.webkitCompassHeading // iOS：已是正北顺时针
    absolute = true
  } else if (alpha !== null && alpha !== undefined) {
    // Android：alpha 多为相对值/非绝对；绝对值事件时 heading = 360 - alpha
    const isAbsolute = (e as DeviceOrientationEvent).absolute === true
    heading = (360 - alpha) % 360
    absolute = isAbsolute
  }

  const o: Orientation = { heading, pitch, roll, absolute }
  handlers.forEach((h) => h(o))
}

/** 是否需要权限弹窗（iOS）。返回是否最终可用。 */
export async function enableOrientation(): Promise<boolean> {
  try {
    const anyDOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    if (typeof anyDOE?.requestPermission === 'function') {
      const res = await anyDOE.requestPermission()
      if (res !== 'granted') return false
    }
  } catch {
    return false
  }
  if (!attached) {
    window.addEventListener('deviceorientationabsolute', onOrient as EventListener, true)
    window.addEventListener('deviceorientation', onOrient as EventListener, true)
    attached = true
  }
  return true
}

export function subscribeOrientation(fn: Handler): () => void {
  handlers.add(fn)
  return () => handlers.delete(fn)
}

export function supportsOrientation(): boolean {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window
}
