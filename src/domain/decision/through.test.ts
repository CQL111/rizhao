import { describe, expect, it } from 'vitest'
import { throughVerdict } from './through'

describe('throughVerdict', () => {
  it('south + north windows → through (通透)', () => {
    const r = throughVerdict([180, 0])
    expect(r.through).toBe(true)
    expect(r.oppositionDeg).toBeCloseTo(180)
    expect(r.label).toContain('通透')
  })

  it('east + west → through', () => {
    const r = throughVerdict([90, 270])
    expect(r.through).toBe(true)
  })

  it('south + southeast (45° apart) → not through', () => {
    const r = throughVerdict([180, 135])
    expect(r.through).toBe(false)
  })

  it('single window → not through', () => {
    const r = throughVerdict([180])
    expect(r.through).toBe(false)
    expect(r.pair).toBeNull()
  })

  it('picks the most-opposed pair among many', () => {
    const r = throughVerdict([180, 0, 90])
    expect(r.oppositionDeg).toBeCloseTo(180)
    expect(r.through).toBe(true)
  })
})
