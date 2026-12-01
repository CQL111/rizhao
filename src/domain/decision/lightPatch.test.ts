import { describe, expect, it } from 'vitest'
import { floorLightPatch } from './lightPatch'

describe('floorLightPatch', () => {
  it('45° sun, sill 0.9, head 2.1 → deep edge 2.1m, near 0.9m', () => {
    const p = floorLightPatch(45, 0.9, 2.1)!
    expect(p.farDepth).toBeCloseTo(2.1, 1)
    expect(p.nearDepth).toBeCloseTo(0.9, 1)
    expect(p.width).toBeCloseTo(1.2, 1)
  })

  it('low winter sun (20°) reaches deeper than high summer sun (70°)', () => {
    const winter = floorLightPatch(20, 0.9, 2.1)!
    const summer = floorLightPatch(70, 0.9, 2.1)!
    expect(winter.farDepth).toBeGreaterThan(summer.farDepth)
  })

  it('low sun 30° → far ≈ 2.1/tan30 ≈ 3.64m', () => {
    const p = floorLightPatch(30, 0.9, 2.1)!
    expect(p.farDepth).toBeCloseTo(2.1 / Math.tan((30 * Math.PI) / 180), 2)
  })

  it('clamps to room depth', () => {
    const p = floorLightPatch(20, 0.9, 2.1, 3)!
    expect(p.farDepth).toBeLessThanOrEqual(3)
    expect(p.farDepth).toBeCloseTo(3, 5)
  })

  it('null when sun at/below horizon', () => {
    expect(floorLightPatch(0, 0.9, 2.1)).toBeNull()
    expect(floorLightPatch(-5, 0.9, 2.1)).toBeNull()
  })
})
