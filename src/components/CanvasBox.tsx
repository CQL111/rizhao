import { useEffect, useRef } from 'react'

/** 通用 canvas 包装：依赖变化后调用 draw。 */
export function CanvasBox({
  draw,
  deps,
  onTap,
  className,
}: {
  draw: (canvas: HTMLCanvasElement) => void
  deps: unknown[]
  onTap?: (clientX: number, canvas: HTMLCanvasElement) => void
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    // 等布局稳定
    const raf = requestAnimationFrame(() => draw(canvas))
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return (
    <canvas
      ref={ref}
      className={className}
      onClick={(e) => onTap?.(e.clientX, e.currentTarget)}
    />
  )
}
