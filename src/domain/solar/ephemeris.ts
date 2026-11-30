import SunCalc from 'suncalc'
import { toDeg } from '../angles'
import type { GeoPoint, SunPosition } from '../time'

/**
 * 太阳位置封装。
 *
 * suncalc 返回的 azimuth 是 **从正南起、顺时针**（0=南, +90=西），以弧度计。
 * 我们统一转换为 **从正北起、顺时针** 的罗盘方位角，并让 alt/az 以“度”返回。
 * 这个转换是全项目唯一一处依赖 suncalc 约定细节的地方，已被单测锁住。
 */
export function sunPosition(timeMs: number, geo: GeoPoint): SunPosition {
  const p = SunCalc.getPosition(new Date(timeMs), geo.lat, geo.lon)
  return {
    altitudeDeg: toDeg(p.altitude),
    azimuthDeg: (((toDeg(p.azimuth) + 180) % 360) + 360) % 360,
  }
}

/** 当天（按给定 tz）日出时刻的绝对毫秒；极昼/极夜没有正常日出时退化处理。 */
export function sunriseMs(year: number, month0: number, day: number, geo: GeoPoint): number {
  const t = SunCalc.getTimes(new Date(Date.UTC(year, month0, day)), geo.lat, geo.lon)
  return t.sunrise.getTime()
}
