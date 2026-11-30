import { describe, expect, it } from 'vitest'
import { sunPosition } from './ephemeris'
import { sampleDay } from './annual'
import { formatHM, makeDayContext, localMidnightMs, wallParts } from '../time'

const BEIJING = { lat: 39.9042, lon: 116.4074 }
const SHANGHAI = { lat: 31.2304, lon: 121.4737 }

describe('ephemeris (suncalc wrapper)', () => {
  it('太阳在正午附近时方位角接近正南 (北京, 春分)', () => {
    // 2024-03-20 前后，北京时间约 12:15 太阳正午
    const noon = Date.UTC(2024, 2, 20, 4, 15) // 12:15 CST
    const p = sunPosition(noon, BEIJING)
    expect(p.azimuthDeg).toBeGreaterThan(170)
    expect(p.azimuthDeg).toBeLessThan(190)
    expect(p.altitudeDeg).toBeGreaterThan(40)
  })

  it('冬至正午太阳高度角约 26.6° (北京, 纬度 39.9°)', () => {
    const noon = Date.UTC(2023, 11, 22, 4, 15)
    const p = sunPosition(noon, BEIJING)
    // 90 - 39.9042 + (-23.44) ≈ 26.66
    expect(p.altitudeDeg).toBeGreaterThan(25.5)
    expect(p.altitudeDeg).toBeLessThan(27.8)
    // 正午方位在南侧
    expect(p.azimuthDeg).toBeGreaterThan(170)
    expect(p.azimuthDeg).toBeLessThan(190)
  })

  it('夏至正午太阳高度角约 73.5° (北京)', () => {
    const noon = Date.UTC(2024, 5, 21, 4, 15)
    const p = sunPosition(noon, BEIJING)
    expect(p.altitudeDeg).toBeGreaterThan(71)
    expect(p.altitudeDeg).toBeLessThan(75.5)
  })

  it('太阳方位角在上午 < 180（东侧），下午 > 180（西侧）', () => {
    const morning = sunPosition(Date.UTC(2024, 2, 20, 2, 0), SHANGHAI) // 10:00 CST
    const afternoon = sunPosition(Date.UTC(2024, 2, 20, 7, 0), SHANGHAI) // 15:00 CST
    expect(morning.azimuthDeg).toBeLessThan(180)
    expect(afternoon.azimuthDeg).toBeGreaterThan(180)
  })
})

describe('timezone handling', () => {
  it('localMidnight 对 Asia/Shanghai 是 UTC 前一天 16:00', () => {
    const ms = localMidnightMs(2024, 2, 20, 'Asia/Shanghai')
    const d = new Date(ms)
    expect(d.getUTCHours()).toBe(16)
    expect(d.getUTCDate()).toBe(19)
    expect(wallParts(ms, 'Asia/Shanghai').hour).toBe(0)
  })

  it('day context 跨 DST 不一定 24h，但 Asia/Shanghai 恒为 24h', () => {
    const ctx = makeDayContext(2024, 2, 20, 'Asia/Shanghai')
    expect(ctx.dayEndMs - ctx.dayStartMs).toBe(24 * 3600_000)
  })

  it('sampleDay 的墙钟时间覆盖 0..24', () => {
    const samples = sampleDay(2024, 11, 21, BEIJING, 'Asia/Shanghai', 60)
    expect(samples.length).toBe(24)
    expect(formatHM(samples[0].wallHour)).toBe('00:00')
    expect(formatHM(samples[12].wallHour)).toBe('12:00')
  })

  it('formatHM 处理进位', () => {
    expect(formatHM(0)).toBe('00:00')
    expect(formatHM(12.5)).toBe('12:30')
    expect(formatHM(23.999)).toBe('24:00'.replace('24', '24'))
  })
})
