/**
 * 定位工具：自动定位 + 可读的错误诊断。
 * 常见失败原因：
 *   - 非安全来源（http://局域网IP、file://）→ 浏览器直接禁掉定位；
 *   - 微信/QQ 等内置浏览器 → 常静默拒绝；
 *   - 系统定位服务关闭 / 应用无定位权限；
 *   - 用户点了“拒绝”。
 */

export interface Fix {
  lat: number
  lon: number
  accuracy: number
}

export function isInAppBrowser(): boolean {
  const ua = navigator.userAgent.toLowerCase()
  if (/micromessenger|weibo|alipay|dingtalk|miniprogram/.test(ua)) return true
  return /\sqq\//.test(ua)
}

export function geolocationSupport(): { ok: boolean; reason?: string } {
  if (!('geolocation' in navigator) || !navigator.geolocation) {
    return { ok: false, reason: '此浏览器不支持定位 API。请用较新的 Chrome / Safari。' }
  }
  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: '当前是非安全来源（http/file）。浏览器只在 https（或 localhost）下允许定位，请改用线上 https 地址打开。',
    }
  }
  if (isInAppBrowser()) {
    return {
      ok: false,
      reason:
        '检测到你在微信/QQ 等内置浏览器里——它们常静默禁用定位。请点右上角“在浏览器打开”，用 Safari / Chrome 访问本页。',
    }
  }
  return { ok: true }
}

function describeGeoError(e: GeolocationPositionError, inApp: boolean): string {
  const inAppHint = inApp ? '（检测到内置浏览器，请先在 Safari/Chrome 打开。）' : ''
  switch (e.code) {
    case e.PERMISSION_DENIED:
      return [
        '定位权限被拒绝。处理：',
        '• 看地址栏左侧的🔒/站点设置，把“位置”改为允许，再试；',
        '• iPhone：设置 → Safari → 位置，选“允许”或“询问”；',
        '• 系统定位服务是否开启：iPhone 设置 → 隐私 → 定位服务。',
        inAppHint,
      ]
        .filter(Boolean)
        .join('\n')
    case e.POSITION_UNAVAILABLE:
      return '暂时拿不到位置（GPS/基站不可用）。到户外或靠近窗户再试，或直接手填经纬度。'
    case e.TIMEOUT:
      return '定位超时。再试一次，或直接手填经纬度。'
    default:
      return '定位失败：' + e.message
  }
}

export function getPosition(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy,
        }),
      (err) => reject(new Error(describeGeoError(err, isInAppBrowser()))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    )
  })
}
