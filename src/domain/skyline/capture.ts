import { norm360 } from '../angles'

/**
 * “点楼顶”的录入模型：
 *   - 选中一个朝向（窗外正前方，例如 南/东南），面板以该朝向为中心、左右各展开 span°；
 *   - 用户在面板上点选“楼顶轮廓”，x 映射为方位角、y 映射为仰角；
 *   - 落点换算回全局罗盘方位角（正北 0、顺时针）。
 * 无 FOV、无镜头畸变、无需相机——手机上也能快速录入。
 */

export type CapturePreset = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'

export const PRESET_AZIMUTH: Record<CapturePreset, number> = {
  N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315,
}

export const PRESET_LABEL: Record<CapturePreset, string> = {
  N: '北', NE: '东北', E: '东', SE: '东南', S: '南', SW: '西南', W: '西', NW: '西北',
}

export interface WindowConfig {
  centerAzimuth: number
  /** 可视方位宽度（度），默认 120°。 */
  spanAzimuth: number
  /** 仰角范围 [min, max]，默认 0..60°。 */
  minElevation: number
  maxElevation: number
}

export const DEFAULT_WINDOW: WindowConfig = {
  centerAzimuth: 180,
  spanAzimuth: 120,
  minElevation: 0,
  maxElevation: 60,
}

/** 面板 x 比例（0..1）→ 全局方位角。x=0.5 为中心朝向。 */
export function xRatioToAzimuth(xRatio: number, w: WindowConfig): number {
  const offset = (xRatio - 0.5) * w.spanAzimuth
  return norm360(w.centerAzimuth + offset)
}

/** 全局方位角 → 面板 x 比例（可能落在 0..1 之外，调用方需裁剪）。 */
export function azimuthToXRatio(az: number, w: WindowConfig): number {
  // 相对中心的带符号夹角（-180..180）
  const delta = ((norm360(az - w.centerAzimuth + 180) % 360) - 180)
  return 0.5 + delta / w.spanAzimuth
}

/** 面板 y 比例（0 顶部=高仰角，1 底部=低仰角）→ 仰角。 */
export function yRatioToElevation(yRatio: number, w: WindowConfig): number {
  return w.maxElevation - yRatio * (w.maxElevation - w.minElevation)
}

/** 仰角 → 面板 y 比例（0 顶部）。 */
export function elevationToYRatio(el: number, w: WindowConfig): number {
  return (w.maxElevation - el) / (w.maxElevation - w.minElevation)
}
