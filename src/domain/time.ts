/** 太阳历相关的数据与工具。所有时刻用 IANA 时区的“墙上时间”表达。 */

export interface GeoPoint {
  lat: number
  lon: number
}

/** 太阳位置（对外单位：度）。azimuth 以正北为 0、顺时针。 */
export interface SunPosition {
  altitudeDeg: number
  azimuthDeg: number
}

/** 在某个 IANA 时区下，某条位置一天的“墙上时间”绝对时刻（UTC 毫秒）。 */
export interface DayContext {
  /** 当地按 tz 的午夜（当天 00:00:00 的绝对时刻 = EXACT(localMidnight, tz)）。 */
  dayStartMs: number
  /** 次日当地午夜，用于开区间 [dayStartMs, dayEndMs)。跨 DST 时不一定等于 24h。 */
  dayEndMs: number
  /** 仅展示用：墙上时钟 hour（带小数，0..24）。 */
  wallHour: (ms: number) => number
}

export interface SunSample extends SunPosition {
  /** 绝对时刻（UTC 毫秒）。 */
  timeMs: number
}

export const DEFAULT_TIMEZONE = 'Asia/Shanghai'

export function localMidnightMs(year: number, month0: number, day: number, tz: string): number {
  // 用猜测时刻把墙上时间转成绝对时刻，再用算出来的墙上时间反推时区偏移，迭代一次即可收敛。
  let guess = Date.UTC(year, month0, day, 0, 0, 0)
  for (let i = 0; i < 3; i++) {
    const wall = wallParts(guess, tz)
    const target = Date.UTC(year, month0, day, 0, 0, 0)
    const wallAsUtc = Date.UTC(wall.year, wall.month0, wall.day, wall.hour, wall.minute, wall.second)
    guess += target - wallAsUtc
  }
  return guess
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
    formatterCache.set(tz, f)
  }
  return f
}

export function wallParts(ms: number, tz: string) {
  const parts = getFormatter(tz).formatToParts(new Date(ms))
  const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  // en-US 在午夜可能给出 "24" 表示 00 点
  const hour = get('hour') % 24
  return {
    year: get('year'),
    month0: get('month') - 1,
    day: get('day'),
    hour,
    minute: get('minute'),
    second: get('second'),
  }
}

/** 构造某天（按 tz）的 DayContext。 */
export function makeDayContext(year: number, month0: number, day: number, tz: string): DayContext {
  const dayStartMs = localMidnightMs(year, month0, day, tz)
  const dayEndMs = localMidnightMs(year, month0, day + 1, tz)
  return {
    dayStartMs,
    dayEndMs,
    wallHour(ms: number) {
      const p = wallParts(ms, tz)
      return p.hour + p.minute / 60 + p.second / 3600
    },
  }
}

/** 不依赖时区的简洁墙上时间格式化 HH:MM。 */
export function formatHM(hourFloat: number, padHour = true): string {
  const h = Math.floor(hourFloat)
  const m = Math.round((hourFloat - h) * 60)
  // 处理 59.6 分钟进位
  const hh = m === 60 ? h + 1 : h
  const mm = m === 60 ? 0 : m
  return `${padHour ? String(hh).padStart(2, '0') : hh}:${String(mm).padStart(2, '0')}`
}

/** 分钟数 → "Xh Ym" 或 "Ym"。 */
export function formatMinutes(min: number): string {
  if (min < 1) return '0m'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h <= 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}
