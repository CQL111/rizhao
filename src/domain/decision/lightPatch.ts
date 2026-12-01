import { toRad } from '../angles'

/**
 * 室内光斑入深：阳光穿过窗户照进房间，落在地面上的深度。
 *
 * 侧视几何（单位：米）：
 *   窗台高 h_sill、窗头高 h_head，太阳高度角 α。
 *   一条与水平面成 α 的光线，从窗头高度 h_head 射入，水平前进 D 后落到地面：
 *       tan α = h_head / D  →  D_far = h_head / tan α
 *   从窗台射入的光线落到 D_sill = h_sill / tan α。
 *   地面被照亮的一段落在 [D_sill, D_far]，宽度 = (h_head − h_sill)/tan α。
 *
 * α 越小（冬天/早晚）→ 阳光越“斜”、照得越深；α 越大（夏天正午）→ 只在窗边。
 * 这是买房人最关心的“冬天的太阳能不能照到床上/屋里”。
 */

export interface LightPatch {
  /** 地面光斑靠近窗的一边（米）。 */
  nearDepth: number
  /** 地面光斑最深处（米），即阳光能照进的深度。 */
  farDepth: number
  /** 光斑沿进深方向的宽度（米）。 */
  width: number
}

/** 计算光斑；太阳在地平线下时返回 null。可选传入房间进深以截断显示。 */
export function floorLightPatch(
  sunAltitudeDeg: number,
  sillHeightM: number,
  headHeightM: number,
  roomDepthM?: number,
): LightPatch | null {
  if (sunAltitudeDeg <= 1 || headHeightM <= sillHeightM) return null
  const tanA = Math.tan(toRad(Math.min(89, sunAltitudeDeg)))
  let far = headHeightM / tanA
  let near = sillHeightM / tanA
  if (roomDepthM && roomDepthM > 0) {
    far = Math.min(far, roomDepthM)
    near = Math.min(near, roomDepthM)
    if (far <= near) return { nearDepth: far, farDepth: far, width: 0 }
  }
  return { nearDepth: near, farDepth: far, width: Math.max(0, far - near) }
}
