/** 角度与坐标通用工具。所有对外角度单位均为“度”，方位角以正北为 0、顺时针为正。 */

/** 把角度规整到 [0, 360)。 */
export function norm360(deg: number): number {
  const m = deg % 360
  return m < 0 ? m + 360 : m
}

/** 把角度规整到 (-180, 180]，用于计算两个方位角的最小夹角。 */
export function signedDelta(a: number, b: number): number {
  const d = norm360(a - b)
  return d > 180 ? d - 360 : d
}

/** 两个方位角之间的最小夹角（0..180，始终非负）。 */
export function angularDistance(a: number, b: number): number {
  return Math.abs(signedDelta(a, b))
}

export const toRad = (deg: number): number => (deg * Math.PI) / 180
export const toDeg = (rad: number): number => (rad * 180) / Math.PI

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** 判断 v 是否落在 [lo, hi] 区间（方位角会自然处理 0/360 环绕）。 */
export function inRange(v: number, lo: number, hi: number): boolean {
  if (lo <= hi) return v >= lo && v <= hi
  // 环绕区间，如 350° → 10°
  return v >= lo || v <= hi
}
