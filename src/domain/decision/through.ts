import { angularDistance, norm360 } from '../angles'

/**
 * 南北通透判断：看户型是否在“大致相对”的两侧都有窗。
 * 通透的本质是两面窗方向接近相反（相差 ~180°），能形成穿堂风。
 * 这里给出是否通透、以及是哪两个方向构成。
 */

export interface ThroughVerdict {
  through: boolean
  /** 最佳配对的两个方位角（若存在）。 */
  pair: [number, number] | null
  /** 这对窗的实际夹角（度，0..180）；越接近 180 越好。 */
  oppositionDeg: number
  label: string
}

/** 8 个常用朝向。 */
export const EIGHT_DIRS: { az: number; name: string }[] = [
  { az: 0, name: '北' },
  { az: 45, name: '东北' },
  { az: 90, name: '东' },
  { az: 135, name: '东南' },
  { az: 180, name: '南' },
  { az: 225, name: '西南' },
  { az: 270, name: '西' },
  { az: 315, name: '西北' },
]

export function dirName(az: number): string {
  return EIGHT_DIRS[Math.round((((az % 360) + 360) % 360) / 45) % 8].name
}

export function throughVerdict(windowAzimuths: number[]): ThroughVerdict {
  const azs = [...new Set(windowAzimuths.map(norm360))]
  let best: [number, number, number] = [0, 0, 0] // a, b, angularDistance
  for (let i = 0; i < azs.length; i++) {
    for (let j = i + 1; j < azs.length; j++) {
      const d = angularDistance(azs[i], azs[j])
      if (d > best[2]) best = [azs[i], azs[j], d]
    }
  }
  const oppositionDeg = best[2]
  // 夹角 ≥ 135° 视为“基本对穿”（允许 ±45° 偏差）
  const through = azs.length >= 2 && oppositionDeg >= 135
  let label = '未形成对穿'
  if (through) {
    const a = dirName(best[0])
    const b = dirName(best[1])
    label = `基本通透（${a} ↔ ${b}）`
    if (oppositionDeg >= 165) label = `通透（${a} ↔ ${b}）`
  } else if (azs.length < 2) {
    label = '只录了一个朝向'
  }
  return { through, pair: azs.length >= 2 ? [best[0], best[1]] : null, oppositionDeg, label }
}
