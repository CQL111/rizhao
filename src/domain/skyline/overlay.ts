import type { SkylinePoint } from './model'
import { sunPosition } from '../solar/ephemeris'
import { stateAt } from '../solar/daylight'
import { localMidnightMs, wallParts } from '../time'
import type { GeoPoint } from '../time'

/**
 * 全景叠加的核心数据：把某天的太阳轨迹投影到“方位-仰角”平面上，
 * 每个点带上该时刻在地面的光照状态（lit / blocked / night）。
 * UI 层（Canvas）据此把轨迹画在透明的天际线剖面上。
 */
export interface SunPathPoint {
  wallHour: number
  azimuth: number
  altitude: number
  state: 'lit' | 'blocked' | 'night'
}

export function projectSunPath(
  year: number,
  month0: number,
  dayNum: number,
  geo: GeoPoint,
  tz: string,
  skyline: SkylinePoint[],
  stepMinutes = 10,
): SunPathPoint[] {
  const start = localMidnightMs(year, month0, dayNum, tz)
  const end = localMidnightMs(year, month0, dayNum + 1, tz)
  const step = stepMinutes * 60000
  const out: SunPathPoint[] = []
  for (let ms = start; ms < end; ms += step) {
    const s = sunPosition(ms, geo)
    const p = wallParts(ms, tz)
    out.push({
      wallHour: p.hour + p.minute / 60,
      azimuth: s.azimuthDeg,
      altitude: s.altitudeDeg,
      state: stateAt(s, skyline),
    })
  }
  return out
}
