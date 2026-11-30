/**
 * 楼高 / 距离 / 仰角 的互相换算。
 *
 * 核心事实：日照遮挡只由「楼顶仰角」决定，与距离无关——
 * 距离只影响“多少米高、多远”会折算成这个仰角。
 * 这里同时提供正算（楼层+距离→仰角）与反算（仰角+距离→需要多高的楼），
 * 方便判断“远处那栋楼，要挡到这个角度得有多高/多远”。
 */

export const FLOOR_HEIGHT_M = 3.0
/** 女儿墙等，粗略加在楼顶。 */
export const PARAPET_M = 1.0
/** 视点相对本层地面的高度。 */
export const EYE_HEIGHT_M = 1.5

/** 你所在楼层的视点离地高度（米）。 */
export function eyeHeight(eyeFloor: number): number {
  return eyeFloor * FLOOR_HEIGHT_M + EYE_HEIGHT_M
}

/** 一栋 floors 层楼的楼顶离地高度（米）。 */
export function buildingHeight(floors: number): number {
  return floors * FLOOR_HEIGHT_M + PARAPET_M
}

/** 正算：楼在 distanceM 外、floors 层高时，从 eyeFloor 层看过去的楼顶仰角（度）。 */
export function elevationForBuilding(floors: number, distanceM: number, eyeFloor: number): number {
  const dh = buildingHeight(floors) - eyeHeight(eyeFloor)
  return (Math.atan2(dh, Math.max(1, distanceM)) * 180) / Math.PI
}

/** 反算：在 distanceM 外要达到 angleDeg 的仰角，楼顶需要多高（离地米）。 */
export function impliedBuildingHeight(angleDeg: number, distanceM: number, eyeFloor: number): number {
  return eyeHeight(eyeFloor) + Math.tan((angleDeg * Math.PI) / 180) * Math.max(0, distanceM)
}

/** 反算：在 distanceM 外要达到 angleDeg 的仰角，需要大约几层。 */
export function impliedFloors(angleDeg: number, distanceM: number, eyeFloor: number): number {
  const h = impliedBuildingHeight(angleDeg, distanceM, eyeFloor)
  return Math.max(0, (h - PARAPET_M) / FLOOR_HEIGHT_M)
}
