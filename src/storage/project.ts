import type { GeoPoint } from '../domain/time'
import type { SkylinePoint } from '../domain/skyline/model'

export interface Project {
  version: 1
  geo: GeoPoint
  tz: string
  timezoneLabel: string
  skyline: SkylinePoint[]
  /** 录入时用的面板中心朝向等，仅作记录 */
  note: string
  updatedAt: number
}

const KEY = 'rizhao:project:v1'

/** 日照模拟用到的关键默认坐标：北京。首次进入给一个可立即看到结果的示例。 */
export const DEFAULT_GEO: GeoPoint = { lat: 39.9042, lon: 116.4074 }

/** 示例遮挡剖面：南向一栋“对面楼”，档住中午；两侧开阔。 */
export const EXAMPLE_SKYLINE: SkylinePoint[] = [
  { azimuth: 150, elevation: 5 },
  { azimuth: 162, elevation: 22 },
  { azimuth: 180, elevation: 30 },
  { azimuth: 198, elevation: 22 },
  { azimuth: 210, elevation: 5 },
]

export function loadProject(): Project | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Project
    if (p && p.version === 1 && p.geo && Array.isArray(p.skyline)) return p
    return null
  } catch {
    return null
  }
}

export function saveProject(p: Project): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // 忽略配额/隐私模式错误
  }
}

export function clearProject(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
