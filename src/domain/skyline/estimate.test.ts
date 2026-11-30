import { describe, expect, it } from 'vitest'
import { buildingHeight, elevationForBuilding, eyeHeight, impliedBuildingHeight, impliedFloors } from './estimate'

describe('skyline estimate', () => {
  it('eye/building height basics', () => {
    expect(eyeHeight(10)).toBeCloseTo(31.5)
    expect(buildingHeight(30)).toBeCloseTo(91)
  })

  it('near tall building: 30F at 40m from 10F ≈ 56°', () => {
    expect(elevationForBuilding(30, 40, 10)).toBeCloseTo(56.1, 0)
  })

  it('far tall building: 33F at 600m from 10F ≈ 6.5°', () => {
    const e = elevationForBuilding(33, 600, 10)
    expect(e).toBeGreaterThan(6)
    expect(e).toBeLessThan(7)
  })

  it('more floors → higher angle; more distance → lower angle (monotonic)', () => {
    expect(elevationForBuilding(20, 100, 10)).toBeLessThan(elevationForBuilding(30, 100, 10))
    expect(elevationForBuilding(30, 100, 10)).toBeGreaterThan(elevationForBuilding(30, 300, 10))
  })

  it('distance is folded into the angle (same angle can be near-low or far-high)', () => {
    // 90m 的楼在 40m 外与 180m 的楼在 ~80m 外，仰角相近
    const near = elevationForBuilding(30, 40, 10)
    const far = elevationForBuilding(60, 80, 10)
    expect(Math.abs(near - far)).toBeLessThan(8)
  })

  it('implied floors round-trips with elevationForBuilding', () => {
    const eff = 10
    for (const dist of [50, 100, 300, 600]) {
      for (const floors of [15, 30, 60]) {
        const ang = elevationForBuilding(floors, dist, eff)
        const back = impliedFloors(ang, dist, eff)
        expect(back).toBeCloseTo(floors, 2)
      }
    }
  })

  it('implied height at 0° equals eye height', () => {
    expect(impliedBuildingHeight(0, 500, 10)).toBeCloseTo(eyeHeight(10))
  })

  it('to hold a high angle far away needs absurd height', () => {
    // 56° 仰角在 500m 外需要的楼层数远超现实
    expect(impliedFloors(56, 500, 10)).toBeGreaterThan(200)
  })
})
