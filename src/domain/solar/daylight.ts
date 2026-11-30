import type { SunPosition } from '../time'
import type { SkylinePoint } from '../skyline/model'
import { elevationAt } from '../skyline/model'

export type SunlightState = 'lit' | 'blocked' | 'night'

export interface TimeSample extends SunPosition {
  /** 墙钟小时（0..24，带小数），用于展示。 */
  wallHour: number
  /** 绝对时刻（UTC 毫秒）。 */
  timeMs: number
}

export interface Interval {
  startHour: number
  endHour: number
}

export interface DaylightOptions {
  /** 采样步长（分钟）。 */
  stepMinutes?: number
  /** 判定为“被遮挡”所需的放大余量（度），默认 0.3°。 */
  marginDeg?: number
  /** 当太阳高度角低于该值时不参与比较（视为夜间）。默认 0（地平线）。 */
  minSunAltitude?: number
}

export const DEFAULT_OPTIONS: Required<DaylightOptions> = {
  stepMinutes: 1,
  marginDeg: 0.3,
  minSunAltitude: 0,
}

/** 单个时刻：太阳是否照亮观测点。 */
export function stateAt(
  sun: { altitudeDeg: number; azimuthDeg: number },
  skyline: SkylinePoint[],
  opts: DaylightOptions = {},
): SunlightState {
  const { marginDeg, minSunAltitude } = { ...DEFAULT_OPTIONS, ...opts }
  if (sun.altitudeDeg <= minSunAltitude) return 'night'
  const sky = elevationAt(skyline, sun.azimuthDeg)
  return sun.altitudeDeg > sky + marginDeg ? 'lit' : 'blocked'
}

/**
 * 对“已算好的当日采样序列”做判定与汇总。采样序列由调用方按时区/日期生成（见 sampleDay）。
 */
export interface DaylightResult {
  states: SunlightState[]
  intervals: Interval[]
  totalMinutes: number
  longestMinutes: number
  amMinutes: number
  pmMinutes: number
  sunriseHour: number | null
  sunsetHour: number | null
  solarNoonHour: number | null
  solarNoonAltitude: number | null
  /** 上午净光照开始/结束（首个/最后一个 lit）。 */
  firstLitHour: number | null
  lastLitHour: number | null
}

/** 计算净光照时长等汇总。 */
export function analyzeDay(
  samples: TimeSample[],
  skyline: SkylinePoint[],
  opts: DaylightOptions = {},
): DaylightResult {
  const merged = { ...DEFAULT_OPTIONS, ...opts }
  const states = samples.map((s) => stateAt(s, skyline, opts))

  let totalMinutes = 0
  let amMinutes = 0
  let pmMinutes = 0
  const intervals: Interval[] = []
  let runStart = -1

  for (let i = 0; i < samples.length; i++) {
    const lit = states[i] === 'lit'
    if (lit) {
      totalMinutes += merged.stepMinutes
      if (samples[i].wallHour < 12) amMinutes += merged.stepMinutes
      else pmMinutes += merged.stepMinutes
    }
    if (lit && runStart < 0) runStart = i
    if (!lit && runStart >= 0) {
      intervals.push({
        startHour: samples[runStart].wallHour,
        endHour: samples[i - 1].wallHour,
      })
      runStart = -1
    }
  }
  if (runStart >= 0) {
    intervals.push({
      startHour: samples[runStart].wallHour,
      endHour: samples[samples.length - 1].wallHour,
    })
  }

  // 连续光照：按区间长度求最大值
  let longest = 0
  for (const iv of intervals) {
    const len = Math.max(0, iv.endHour - iv.startHour)
    if (len > longest) longest = len
  }

  // 日出/日落：阳光越过地平线的时刻
  let sunriseHour: number | null = null
  let sunsetHour: number | null = null
  let solarNoonHour: number | null = null
  let solarNoonAltitude: number | null = null
  for (const s of samples) {
    if (s.altitudeDeg > 0) {
      if (sunriseHour === null) sunriseHour = s.wallHour
      sunsetHour = s.wallHour
    }
    if (solarNoonAltitude === null || s.altitudeDeg > solarNoonAltitude) {
      solarNoonAltitude = s.altitudeDeg
      solarNoonHour = s.wallHour
    }
  }

  const litIdx = states.map((s, i) => (s === 'lit' ? i : -1)).filter((i) => i >= 0)

  return {
    states,
    intervals,
    totalMinutes,
    longestMinutes: Math.round(longest * 60),
    amMinutes,
    pmMinutes,
    sunriseHour,
    sunsetHour,
    solarNoonHour,
    solarNoonAltitude,
    firstLitHour: litIdx.length ? samples[litIdx[0]].wallHour : null,
    lastLitHour: litIdx.length ? samples[litIdx[litIdx.length - 1]].wallHour : null,
  }
}

/**
 * 用 ±方位/±仰角误差重算，得到时长区间（credibility band）。
 * 做法：把整条剖面整体抬升 altErrDeg，并在方位上左右各平移 azErrDeg，
 * 取这几种偏保守情形里的最小值作为下界、未扰动时的值作为上界。
 * 结果单位为分钟。
 */
export function uncertaintyBand(
  samples: TimeSample[],
  skyline: SkylinePoint[],
  opts: DaylightOptions,
  azErrDeg: number,
  altErrDeg: number,
): [number, number] {
  const step = opts.stepMinutes ?? DEFAULT_OPTIONS.stepMinutes
  const variants = [
    skyline.map((p) => ({ ...p, elevation: p.elevation + altErrDeg })),
    skyline.map((p) => ({ azimuth: p.azimuth - azErrDeg, elevation: p.elevation + altErrDeg })),
    skyline.map((p) => ({ azimuth: p.azimuth + azErrDeg, elevation: p.elevation + altErrDeg })),
  ]
  let low = Infinity
  for (const pts of variants) {
    let sum = 0
    for (const s of samples) if (stateAt(s, pts, opts) === 'lit') sum += step
    low = Math.min(low, sum)
  }
  return [low, analyzeDay(samples, skyline, opts).totalMinutes]
}
