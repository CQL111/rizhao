import { describe, expect, it } from 'vitest'
import { elevationAt, dedupePoints } from './model'

describe('skyline interpolation', () => {
  const flat = [
    { azimuth: 90, elevation: 10 },
    { azimuth: 270, elevation: 20 },
  ]

  it('returns exact value at a point', () => {
    expect(elevationAt(flat, 90)).toBeCloseTo(10)
    expect(elevationAt(flat, 270)).toBeCloseTo(20)
  })

  it('interpolates linearly between two points', () => {
    expect(elevationAt(flat, 180)).toBeCloseTo(15)
  })

  it('handles wrap-around between last and first point', () => {
    // 350° → 10° 之间环绕，中点 0° 处线性值为 30
    const pts = [
      { azimuth: 350, elevation: 20 },
      { azimuth: 10, elevation: 40 },
    ]
    expect(elevationAt(pts, 0)).toBeCloseTo(30)
    expect(elevationAt(pts, 355)).toBeCloseTo(25)
  })

  it('single point applies everywhere', () => {
    expect(elevationAt([{ azimuth: 180, elevation: 25 }], 0)).toBe(25)
  })

  it('empty skyline means horizon (0)', () => {
    expect(elevationAt([], 123)).toBe(0)
  })

  it('dedupe removes near-duplicate azimuths', () => {
    const d = dedupePoints([
      { azimuth: 10, elevation: 5 },
      { azimuth: 10.1, elevation: 6 },
      { azimuth: 200, elevation: 8 },
    ])
    expect(d.length).toBe(2)
  })
})
