import { describe, expect, it } from 'vitest'
import { norm360, signedDelta, angularDistance, inRange } from './angles'

describe('angles', () => {
  it('norm360 wraps negatives and >360', () => {
    expect(norm360(-10)).toBeCloseTo(350)
    expect(norm360(370)).toBeCloseTo(10)
    expect(norm360(0)).toBe(0)
  })
  it('signedDelta takes shortest signed difference', () => {
    expect(signedDelta(10, 350)).toBeCloseTo(20)
    expect(signedDelta(350, 10)).toBeCloseTo(-20)
    expect(signedDelta(180, 0)).toBeCloseTo(180)
  })
  it('angularDistance is non-negative', () => {
    expect(angularDistance(350, 10)).toBeCloseTo(20)
    expect(angularDistance(0, 180)).toBeCloseTo(180)
  })
  it('inRange handles wrap-around interval', () => {
    expect(inRange(355, 350, 10)).toBe(true)
    expect(inRange(5, 350, 10)).toBe(true)
    expect(inRange(180, 350, 10)).toBe(false)
  })
})
