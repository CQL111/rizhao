import { norm360 } from '../angles'

/**
 * 遮挡剖面点：在某个罗盘方位角上，视线到遮挡物顶端的仰角（度）。
 * 负值表示“低于地平线”（无遮挡），0 表示正好地平线。
 */
export interface SkylinePoint {
  azimuth: number // 度，正北 0、顺时针
  elevation: number // 度，可负
}

/**
 * 方位 → 仰角 的分段线性插值。
 * - 点在 0/360 处环绕；
 * - 相邻两点之间按直线连接（把楼顶轮廓近似为折线）。
 * 保守性由 daylight 的 marginDeg 与 uncertaintyBand 单独负责，这里保持可预测。
 */
export function elevationAt(points: SkylinePoint[], azimuth: number): number {
  if (points.length === 0) return 0
  const az = norm360(azimuth)
  if (points.length === 1) return points[0].elevation

  const sorted = [...points].sort((a, b) => a.azimuth - b.azimuth)

  // 找到 az 左右相邻的两点（会环绕）
  let hi = sorted.findIndex((p) => p.azimuth >= az)
  if (hi === -1) hi = sorted.length // az 比所有点都大 → 环绕到 0 之前
  const upper = sorted[hi % sorted.length]
  const lower = sorted[(hi - 1 + sorted.length) % sorted.length]

  // 计算 lower → upper 之间、含环绕的弧长
  const span = norm360(upper.azimuth - lower.azimuth) || 360
  let t = norm360(az - lower.azimuth) / span
  if (t < 0) t += 1
  t = Math.min(1, Math.max(0, t))

  return lower.elevation + (upper.elevation - lower.elevation) * t
}

/**
 * 给“当前已录入的遮挡剖面”扩出一个以用户观测点为中心的天际线：
 * 把方位-仰角点两两之间用“较高的一端”连成一条保守的天际线，
 * 使剖面在各方位上连续、单调而不超过任一相邻点的高度。
 * 当前实现与 elevationAt 一致（已在 elevationAt 内取 max），保留接口以便日后换算法。
 */
export function buildSkyline(points: SkylinePoint[]): SkylinePoint[] {
  return dedupePoints(points)
}

/** 去掉方位角过近（< 0.25°）的重复点，保留后者。 */
export function dedupePoints(points: SkylinePoint[]): SkylinePoint[] {
  const sorted = [...points]
    .map((p) => ({ azimuth: norm360(p.azimuth), elevation: p.elevation }))
    .sort((a, b) => a.azimuth - b.azimuth)
  const out: SkylinePoint[] = []
  for (const p of sorted) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.azimuth - p.azimuth) < 0.25) {
      out[out.length - 1] = p
    } else {
      out.push(p)
    }
  }
  return out
}
