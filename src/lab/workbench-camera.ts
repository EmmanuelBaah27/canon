export const workbenchFramePointer = 'canon:workbench-frame-pointer'
export type FramePointer = Point & { phase: 'start' | 'move' | 'stop'; id: number }

export const workbenchCameraChange = 'canon:workbench-camera-change'

export type Point = { x: number; y: number }
export type Camera = Point & { scale: number }

export function fitCamera(viewportWidth: number, viewportHeight: number, width: number, height: number, padding: number): Camera {
  if (width <= viewportWidth && height <= viewportHeight) return { x: 0, y: 0, scale: 1 }
  const horizontalPadding = Math.min(padding, viewportWidth / 4)
  const verticalPadding = Math.min(padding, viewportHeight / 4)
  return { x: 0, y: 0, scale: Math.min(1, (viewportWidth - horizontalPadding * 2) / width, (viewportHeight - verticalPadding * 2) / height) }
}

export function zoomCamera(camera: Camera, scale: number, anchor: Point, fitScale: number): Camera {
  const next = Math.max(Math.min(0.35, fitScale), Math.min(1.8, scale))
  const ratio = next / camera.scale
  return {
    x: anchor.x - (anchor.x - camera.x) * ratio,
    y: anchor.y - (anchor.y - camera.y) * ratio,
    scale: next,
  }
}

export function panCamera(camera: Camera, delta: Point): Camera {
  return { ...camera, x: camera.x + delta.x, y: camera.y + delta.y }
}
