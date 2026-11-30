import type { GeoPoint } from '../time'
import { makeDayContext } from '../time'
import { sunPosition } from './ephemeris'
import type { TimeSample } from './daylight'
import type { SkylinePoint } from '../skyline/model'
import { stateAt } from './daylight'

/** 生成某个日期（按 tz 的当地日）从 00:00 到 24:00 的太阳采样序列。 */
export function sampleDay(
  year: number,
  month0: number,
  day: number,
  geo: GeoPoint,
  tz: string,
  stepMinutes = 1,
): TimeSample[] {
  const ctx = makeDayContext(year, month0, day, tz)
  const stepMs = stepMinutes * 60_000
  const out: TimeSample[] = []
  for (let ms = ctx.dayStartMs; ms < ctx.dayEndMs; ms += stepMs) {
    const p = sunPosition(ms, geo)
    out.push({
      timeMs: ms,
      wallHour: ctx.wallHour(ms),
      altitudeDeg: p.altitudeDeg,
      azimuthDeg: p.azimuthDeg,
    })
  }
  return out
}

export interface DayHeatRow {
  month0: number
  day: number
  /** 该行内各时段（按 localHour 0..24 取整桶）的状态。 */
  cells: ('lit' | 'blocked' | 'night')[]
  sunlitMinutes: number
}

export interface AnnualResult {
  rows: DayHeatRow[]
  /** 12 个月的日均光照分钟数。 */
  monthlyAvg: number[]
  /** 全年净光照分钟数（各日均值×365 概念，这里给日均）。 */
  yearAvg: number
}

/** 全年热力：按天×小时（半点或整点）给出状态。
 * 采样点取每 10 分钟步长判定，但按小时桶聚合为 lit/blocked/night 取“多数”。
 */
export function analyzeYear(
  year: number,
  geo: GeoPoint,
  tz: string,
  skyline: SkylinePoint[],
  hourBucketStep = 1,
): AnnualResult {
  const rows: DayHeatRow[] = []
  for (let month0 = 0; month0 < 12; month0++) {
    const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
    for (let day = 1; day <= daysInMonth; day++) {
      const samples = sampleDay(year, month0, day, geo, tz, 10)
      const nBuckets = Math.round(24 / hourBucketStep)
      const bucketStates: ('lit' | 'blocked' | 'night')[][] = Array.from({ length: nBuckets }, () => [])
      let sunlitMinutes = 0
      for (const s of samples) {
        const state = stateAt(s, skyline)
        if (state === 'lit') sunlitMinutes += 10
        const b = Math.min(nBuckets - 1, Math.floor(s.wallHour / hourBucketStep))
        bucketStates[b].push(state)
      }
      const cells = bucketStates.map((arr) => {
        if (arr.length === 0) return 'night' as const
        const lit = arr.filter((x) => x === 'lit').length
        const blocked = arr.filter((x) => x === 'blocked').length
        if (lit >= arr.length / 2) return 'lit' as const
        if (blocked >= arr.length / 2) return 'blocked' as const
        return lit >= blocked ? ('lit' as const) : ('blocked' as const)
      })
      rows.push({ month0, day, cells, sunlitMinutes })
    }
  }

  const monthlyAvg = Array.from({ length: 12 }, () => 0)
  const monthCounts = Array.from({ length: 12 }, () => 0)
  for (const r of rows) {
    monthlyAvg[r.month0] += r.sunlitMinutes
    monthCounts[r.month0] += 1
  }
  for (let m = 0; m < 12; m++) monthlyAvg[m] = monthlyAvg[m] / Math.max(1, monthCounts[m])
  const yearAvg = rows.reduce((a, r) => a + r.sunlitMinutes, 0) / Math.max(1, rows.length)

  return { rows, monthlyAvg, yearAvg }
}
