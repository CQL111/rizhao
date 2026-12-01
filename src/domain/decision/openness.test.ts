import { describe, expect, it } from 'vitest'
import { coverageRange, opennessScore, peakObstruction } from './openness'

describe('coverageRange', () => {
  it('flat all-around ring → span 360', () => {
    const pts = [
      { azimuth: 0, elevation: 0 },
      { azimuth: 90, elevation: 0 },
      { azimuth: 180, elevation: 0 },
      { azimuth: 270, elevation: 0 },
    ]
    const c = coverageRange(pts)!
    expect(c.span).toBeCloseTo(360, 0)
  })
  it('a southern arc 120..240 → span ≈ 120, start ≈ 120', () => {
    const pts = [
      { azimuth: 120, elevation: 5 },
      { azimuth: 150, elevation: 20 },
      { azimuth: 180, elevation: 30 },
      { azimuth: 210, elevation: 20 },
      { azimuth: 240, elevation: 5 },
    ]
    const c = coverageRange(pts)!
    expect(c.span).toBeCloseTo(120, 0)
    expect(c.start).toBeCloseTo(120, 0)
  })
  it('null when fewer than 2 points', () => {
    expect(coverageRange([])).toBeNull()
    expect(coverageRange([{ azimuth: 90, elevation: 5 }])).toBeNull()
  })
})

describe('opennessScore', () => {
  it('flat horizon → fully open (score ≈ 1, 开阔)', () => {
    const pts = [
      { azimuth: 0, elevation: 0 },
      { azimuth: 120, elevation: 0 },
      { azimuth: 240, elevation: 0 },
    ]
    const r = opennessScore(pts)!
    expect(r.score).toBeCloseTo(1, 1)
    expect(r.label).toBe('开阔')
  })
  it('30° southern wall → noticeably blocked (score < 0.9)', () => {
    const pts = [
      { azimuth: 120, elevation: 0 },
      { azimuth: 150, elevation: 30 },
      { azimuth: 180, elevation: 30 },
      { azimuth: 210, elevation: 30 },
      { azimuth: 240, elevation: 0 },
    ]
    const r = opennessScore(pts)!
    expect(r.score).toBeLessThan(0.9)
    expect(r.blocked).toBeGreaterThan(0.1)
    // sin(30°)=0.5，中段约一半天空被挡
    expect(r.score).toBeGreaterThan(0.4)
  })
  it('null for insufficient coverage', () => {
    expect(opennessScore([{ azimuth: 90, elevation: 5 }])).toBeNull()
  })
})

describe('peakObstruction', () => {
  it('finds the highest point', () => {
    const p = peakObstruction([
      { azimuth: 150, elevation: 12 },
      { azimuth: 180, elevation: 35 },
      { azimuth: 210, elevation: 20 },
    ])!
    expect(p.azimuth).toBeCloseTo(180)
    expect(p.elevation).toBeCloseTo(35)
  })
})
