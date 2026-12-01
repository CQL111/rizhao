import type { SkylinePoint } from '../skyline/model'
import { elevationAt } from '../skyline/model'
import { norm360, toRad } from '../angles'

/**
 * 视野开阔度：在你录入的那段视野里，天空占的“立体角”比例。
 *
 * 物理依据：在方位 φ 上，一堵仰角 e 的墙，挡住的天空立体角占比 = sin(e)。
 * 故该方位可见的天空占比 = 1 − sin(e)。
 * 对一段方位积分取平均，即得整体开阔度（0=全被挡，1=完全开阔）。
 *
 * 这是“看是否压抑/通透”的客观指标，和楼有多远无关，只看角度。
 */

export interface Coverage {
  /** 数据覆盖的起始方位（度）。 */
  start: number
  /** 覆盖的方位跨度（度），≤360。 */
  span: number
  count: number
}

/** 由剖面点推断其覆盖的连续方位弧（用“最大空弧”法，正确处理 0/360 环绕）。 */
export function coverageRange(points: SkylinePoint[]): Coverage | null {
  if (points.length < 2) return null
  const azs = points.map((p) => norm360(p.azimuth)).sort((a, b) => a - b)
  // 相邻点之间的弧长（含首尾环绕）
  const arcs: number[] = []
  for (let i = 0; i < azs.length; i++) {
    const cur = azs[i]
    const next = i + 1 < azs.length ? azs[i + 1] : azs[0] + 360
    arcs.push(next - cur)
  }
  let maxArc = -1
  let maxIdx = 0
  for (let i = 0; i < arcs.length; i++) {
    if (arcs[i] > maxArc) {
      maxArc = arcs[i]
      maxIdx = i
    }
  }
  // 均匀环绕（最大弧不明显大于平均间距）→ 视为覆盖整圈
  const even = 360 / azs.length
  if (maxArc <= even * 1.6) {
    return { start: azs[0], span: 360, count: azs.length }
  }
  // 否则缺口 = 最大空弧；覆盖起点是缺口之后的那个点
  const start = maxIdx + 1 < azs.length ? azs[maxIdx + 1] : azs[0]
  return { start, span: 360 - maxArc, count: azs.length }
}

export interface OpennessResult {
  /** 0..1，1=完全开阔无遮挡。 */
  score: number
  /** 平均被挡的天空占比（= 1 − score 的近似，但按 sin 定义）。 */
  blocked: number
  coverage: Coverage
  /** 定性描述。 */
  label: '开阔' | '较好' | '一般' | '偏压抑'
}

const STEP = 1

export function opennessScore(points: SkylinePoint[]): OpennessResult | null {
  const cov = coverageRange(points)
  if (!cov) return null
  const steps = Math.max(1, Math.round(cov.span / STEP))
  let sumVisible = 0
  for (let i = 0; i <= steps; i++) {
    const az = norm360(cov.start + (i / steps) * cov.span)
    const e = Math.max(0, elevationAt(points, az))
    sumVisible += 1 - Math.sin(toRad(Math.min(90, e)))
  }
  const score = sumVisible / (steps + 1)
  const blocked = 1 - score
  let label: OpennessResult['label'] = '一般'
  if (score >= 0.8) label = '开阔'
  else if (score >= 0.62) label = '较好'
  else if (score >= 0.42) label = '一般'
  else label = '偏压抑'
  return { score, blocked, coverage: cov, label }
}

/** 窗外最高遮挡点（仰角最大处）——用于“这栋楼需要多高/多远”。 */
export function peakObstruction(points: SkylinePoint[]): { azimuth: number; elevation: number } | null {
  if (!points.length) return null
  let best = points[0]
  for (const p of points) if (p.elevation > best.elevation) best = p
  return { azimuth: norm360(best.azimuth), elevation: Math.max(0, best.elevation) }
}
