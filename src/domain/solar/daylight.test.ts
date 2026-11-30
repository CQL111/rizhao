import { describe, expect, it } from 'vitest'
import { analyzeDay, stateAt, uncertaintyBand } from './daylight'
import type { TimeSample } from './daylight'

// 构造一串人造采样：小太阳轨迹 + 简单天际线，便于精确断言
function lineOfSamples(): TimeSample[] {
  // 6:00 → 18:00，每分钟一个点；方位 90° → 270°；高度按抛物线 0→45→0
  const out: TimeSample[] = []
  for (let minute = 0; minute <= 720; minute++) {
    const t = minute / 720 // 0..1
    const hour = 6 + t * 12
    const altitude = Math.sin(t * Math.PI) * 45
    const azimuth = 90 + t * 180
    out.push({ wallHour: hour, timeMs: minute * 60000, altitudeDeg: altitude, azimuthDeg: azimuth })
  }
  return out
}

describe('stateAt', () => {
  it('night when sun below horizon', () => {
    expect(stateAt({ altitudeDeg: -5, azimuthDeg: 180 }, [])).toBe('night')
  })
  it('lit with no obstruction', () => {
    expect(stateAt({ altitudeDeg: 10, azimuthDeg: 180 }, [])).toBe('lit')
  })
  it('blocked when skyline exceeds sun altitude', () => {
    const sky = [{ azimuth: 180, elevation: 20 }]
    expect(stateAt({ altitudeDeg: 10, azimuthDeg: 180 }, sky)).toBe('blocked')
    expect(stateAt({ altitudeDeg: 25, azimuthDeg: 180 }, sky)).toBe('lit')
  })
  it('0.3° margin: grazing counts as blocked', () => {
    const sky = [{ azimuth: 180, elevation: 20 }]
    expect(stateAt({ altitudeDeg: 20.2, azimuthDeg: 180 }, sky)).toBe('blocked')
    expect(stateAt({ altitudeDeg: 20.4, azimuthDeg: 180 }, sky)).toBe('lit')
  })
})

describe('analyzeDay', () => {
  it('with no obstruction, total ≈ all daylight', () => {
    const r = analyzeDay(lineOfSamples(), [])
    // 日光区间：0→720 分钟（边界处高度>0），预计 ≥ 700 分钟
    expect(r.totalMinutes).toBeGreaterThanOrEqual(700)
    expect(r.longestMinutes).toBeGreaterThanOrEqual(700)
    expect(r.amMinutes).toBeGreaterThan(0)
    expect(r.pmMinutes).toBeGreaterThan(0)
    expect(r.intervals.length).toBeGreaterThanOrEqual(1)
  })

  it('a tall southern block removes midday sun', () => {
    // 正南 180° 放一堵 30° 墙，会在太阳高度 <30° 之外仍被挡
    const sky = [{ azimuth: 180, elevation: 30 }]
    const full = analyzeDay(lineOfSamples(), [])
    const blocked = analyzeDay(lineOfSamples(), sky)
    expect(blocked.totalMinutes).toBeLessThan(full.totalMinutes)
  })

  it('a wall that covers everything gives zero', () => {
    const sky = [
      { azimuth: 0, elevation: 90 },
      { azimuth: 359, elevation: 90 },
    ]
    const r = analyzeDay(lineOfSamples(), sky)
    expect(r.totalMinutes).toBe(0)
    expect(r.intervals.length).toBe(0)
  })

  it('sunrise/sunset detected correctly', () => {
    const r = analyzeDay(lineOfSamples(), [])
    expect(r.sunriseHour).toBeCloseTo(6, 0)
    expect(r.sunsetHour).toBeCloseTo(18, 0)
    expect(r.solarNoonAltitude).toBeGreaterThan(44)
  })
})

describe('uncertaintyBand', () => {
  it('lower bound is <= point estimate', () => {
    const samples = lineOfSamples()
    const sky = [{ azimuth: 180, elevation: 10 }]
    const [lo, hi] = uncertaintyBand(samples, sky, {}, 5, 3)
    expect(lo).toBeLessThanOrEqual(hi)
    expect(hi).toBe(analyzeDay(samples, sky).totalMinutes)
  })
})
