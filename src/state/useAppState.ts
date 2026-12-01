import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GeoPoint } from '../domain/time'
import { DEFAULT_TIMEZONE } from '../domain/time'
import type { SkylinePoint } from '../domain/skyline/model'
import { dedupePoints } from '../domain/skyline/model'
import { analyzeDay, uncertaintyBand, stateAt } from '../domain/solar/daylight'
import { sampleDay, analyzeYear } from '../domain/solar/annual'
import { projectSunPath } from '../domain/skyline/overlay'
import { sunPosition } from '../domain/solar/ephemeris'
import { DEFAULT_GEO, EXAMPLE_SKYLINE, loadProject, saveProject, type Project } from '../storage/project'

export type TabKey = 'decision' | 'setup' | 'overlay' | 'timeline' | 'annual' | 'live' | 'analysis'

interface DateParts {
  year: number
  month0: number
  day: number
}

function defaultDateParts(): DateParts {
  const d = new Date()
  return { year: d.getFullYear(), month0: d.getMonth(), day: d.getDate() }
}

export interface AppState {
  tab: TabKey
  setTab: (t: TabKey) => void
  geo: GeoPoint
  setGeo: (g: GeoPoint) => void
  tz: string
  setTz: (t: string) => void
  skyline: SkylinePoint[]
  setSkyline: (s: SkylinePoint[]) => void
  /** 录入面板的中心朝向（度） */
  centerAzimuth: number
  setCenterAzimuth: (a: number) => void
  /** 录入面板方位跨度 */
  spanAzimuth: number
  setSpanAzimuth: (a: number) => void
  date: DateParts
  setDate: (d: DateParts) => void
  window2: { centerAzimuth: number; spanAzimuth: number; minElevation: number; maxElevation: number }
  showDemo: () => void
  clearSkyline: () => void
  resetDate: () => void
}

export function useAppState(): AppState {
  const saved = useMemo(() => loadProject(), [])
  const [tab, setTab] = useState<TabKey>('decision')
  // 首次打开（无存档）直接给“北京 + 示例剖面”，双击 HTML 就能看到结果，而不是空白页
  const [geo, setGeo] = useState<GeoPoint>(saved?.geo ?? DEFAULT_GEO)
  const [tz, setTz] = useState<string>(saved?.tz ?? DEFAULT_TIMEZONE)
  const [skyline, setSkylineRaw] = useState<SkylinePoint[]>(saved?.skyline ?? EXAMPLE_SKYLINE)
  const [centerAzimuth, setCenterAzimuth] = useState(180)
  const [spanAzimuth, setSpanAzimuth] = useState(120)
  const [date, setDate] = useState<DateParts>(defaultDateParts)

  const setSkyline = useCallback((s: SkylinePoint[]) => setSkylineRaw(dedupePoints(s)), [])

  // 自动持久化
  useEffect(() => {
    const p: Project = {
      version: 1,
      geo,
      tz,
      timezoneLabel: tz,
      skyline,
      note: '',
      updatedAt: Date.now(),
    }
    saveProject(p)
  }, [geo, tz, skyline])

  const showDemo = useCallback(() => {
    setGeo(DEFAULT_GEO)
    setTz(DEFAULT_TIMEZONE)
    setSkylineRaw(EXAMPLE_SKYLINE)
    setCenterAzimuth(180)
    setSpanAzimuth(120)
  }, [])

  const clearSkyline = useCallback(() => setSkylineRaw([]), [])
  const resetDate = useCallback(() => setDate(defaultDateParts()), [])

  const window2 = useMemo(
    () => ({ centerAzimuth, spanAzimuth, minElevation: 0, maxElevation: 60 }),
    [centerAzimuth, spanAzimuth],
  )

  return {
    tab, setTab, geo, setGeo, tz, setTz, skyline, setSkyline,
    centerAzimuth, setCenterAzimuth, spanAzimuth, setSpanAzimuth,
    date, setDate, window2, showDemo, clearSkyline, resetDate,
  }
}

/** 派生：当日采样 + 判定 + 区间。 */
export function useDayResult(geo: GeoPoint, tz: string, date: DateParts, skyline: SkylinePoint[]) {
  return useMemo(() => {
    const samples = sampleDay(date.year, date.month0, date.day, geo, tz, 1)
    const result = analyzeDay(samples, skyline)
    const band = skyline.length ? uncertaintyBand(samples, skyline, {}, 5, 3) : [result.totalMinutes, result.totalMinutes]
    return { samples, result, band }
  }, [geo, tz, date, skyline])
}

/** 派生：全年热力图（较重，依赖 geo/tz/skyline/year）。 */
export function useAnnualResult(geo: GeoPoint, tz: string, skyline: SkylinePoint[], year: number) {
  return useMemo(() => analyzeYear(year, geo, tz, skyline), [geo, tz, skyline, year])
}

/** 实时太阳（用于叠加页）。 */
export function useLiveSun(geo: GeoPoint) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])
  return useMemo(() => {
    const p = sunPosition(now, geo)
    return { ...p, nowMs: now }
  }, [now, geo])
}

/** 派生：叠加页的多条太阳轨迹（夏至/春秋分/冬至）。 */
export function useOverlayArcs(geo: GeoPoint, tz: string, skyline: SkylinePoint[], year: number) {
  return useMemo(() => {
    const dates = [
      { y: year, m: 5, d: 21, label: '夏至' },
      { y: year, m: 2, d: 20, label: '春分' },
      { y: year, m: 11, d: 21, label: '冬至' },
    ]
    return dates.map((dd) => ({
      label: dd.label,
      path: projectSunPath(dd.y, dd.m, dd.d, geo, tz, skyline, 10),
    }))
  }, [geo, tz, skyline, year])
}

export { stateAt }
