import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { MinusIcon, PlusIcon } from '@/components/ui/icons'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fitCamera, panCamera, zoomCamera, workbenchCameraChange, workbenchFramePointer, type FramePointer, type Camera, type Point } from './workbench-camera'

const origin = { x: 0, y: 0 }
const interactive = 'button, a, input, select, textarea, iframe, [contenteditable], [role="slider"], [role="menuitem"]'
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const point = (event: { clientX: number; clientY: number }) => ({ x: event.clientX, y: event.clientY })
const difference = (next: Point, previous: Point) => ({ x: next.x - previous.x, y: next.y - previous.y })

function PreviewDimensions({ target, viewport, camera }: { target: HTMLElement; viewport: HTMLElement; camera: Camera }) {
  const [measurement, setMeasurement] = useState<{ x: number; y: number; width: number; height: number; screenWidth: number; screenHeight: number }>()
  useLayoutEffect(() => {
    const measure = () => {
      if (!viewport.contains(target) || !target.offsetWidth || !target.offsetHeight) {
        setMeasurement(undefined)
        return
      }
      const box = target.getBoundingClientRect()
      const canvas = viewport.getBoundingClientRect()
      setMeasurement({
        x: box.left - canvas.left,
        y: box.top - canvas.top,
        screenWidth: box.width,
        screenHeight: box.height,
        width: target.offsetWidth,
        height: target.offsetHeight,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [camera, target, viewport])
  if (!measurement) return null
  return (
    <>
      <span data-preview-bounds aria-hidden="true"
        className="pointer-events-none absolute z-10 border border-signal/50"
        style={{ left: measurement.x, top: measurement.y, width: measurement.screenWidth, height: measurement.screenHeight }} />
      <span data-preview-dimensions aria-hidden="true"
        className="pointer-events-none absolute z-10 mt-1 -translate-x-1/2 whitespace-nowrap bg-signal px-1.5 py-0.5 font-mono text-xs text-signal-foreground"
        style={{ left: measurement.x + measurement.screenWidth / 2, top: measurement.y + measurement.screenHeight }}>
        {measurement.width} × {measurement.height} px
      </span>
    </>
  )
}

export function WorkbenchViewport({ width, height, padding, className, overlay, zoomHost, onEmptyClick, children }: {
  width: number; height: number; padding: number; className?: string; overlay?: ReactNode; zoomHost?: HTMLElement | null; onEmptyClick?: () => void; children: ReactNode
}) {
  const world = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const fitted = useRef(true)
  const fitScale = useRef(1)
  const [camera, setCamera] = useState<Camera>({ ...origin, scale: 1 })
  const [space, setSpace] = useState(false)
  const [dragging, setDragging] = useState(false)
  const pointers = useRef(new Map<number, Point>())
  const moved = useRef(false)
  const hovered = useRef(false)
  const [dimensionTarget, setDimensionTarget] = useState<HTMLElement | null>(null)

  const fit = useCallback(() => {
    const node = surface.current
    if (!node || !node.clientWidth || !node.clientHeight) return
    const next = fitCamera(node.clientWidth, node.clientHeight, width, height, padding)
    fitScale.current = next.scale
    if (fitted.current) setCamera(next)
  }, [width, height, padding])

  useLayoutEffect(() => {
    const node = surface.current
    if (!node) return
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [fit])

  useLayoutEffect(() => {
    window.dispatchEvent(new Event(workbenchCameraChange))
  }, [camera])

  useEffect(() => {
    const node = surface.current
    if (!node) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1
      const rect = node.getBoundingClientRect()
      const anchor = difference(point(event), { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      fitted.current = false
      setCamera((current) => event.ctrlKey || event.metaKey
        ? zoomCamera(current, current.scale * Math.exp(-event.deltaY * units * 0.006), anchor, fitScale.current)
        : panCamera(current, { x: -event.deltaX * units, y: -event.deltaY * units }))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [])

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const target = event.target
      if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey
        || !(target instanceof HTMLElement) || target.closest(interactive + ', [role="menu"]')
        || !(hovered.current || target === surface.current)) return
      event.preventDefault()
      setSpace(true)
    }
    const release = (event: KeyboardEvent) => { if (event.code === 'Space') setSpace(false) }
    const cancel = () => {
      setSpace(false)
      setDragging(false)
      pointers.current.clear()
    }
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  function start(event: PointerEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof Element) || !event.currentTarget.contains(target)) return
    const active = pointers.current
    if (event.pointerType === 'mouse' && (!space || event.button !== 0)) {
      if (!active.size) moved.current = false
      if (!target.closest(interactive)) event.currentTarget.blur()
      return
    }
    if (active.size >= 2 || (event.pointerType !== 'mouse' && target.closest(interactive))) return
    begin(event.pointerId, point(event))
    if (event.pointerType === 'mouse') {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(true)
    }
  }

  const begin = useCallback((id: number, location: Point) => {
    if (pointers.current.size >= 2) return
    if (!pointers.current.size) moved.current = false
    pointers.current.set(id, location)
  }, [])

  const movePointer = useCallback((id: number, next: Point, node: HTMLElement) => {
    const active = pointers.current
    const previous = active.get(id)
    if (!previous || (!moved.current && active.size === 1 && distance(previous, next) < 4)) return false
    moved.current = true
    active.set(id, next)
    setDragging(true)
    fitted.current = false
    const other = [...active].find(([key]) => key !== id)?.[1]
    if (!other) {
      setCamera((current) => panCamera(current, difference(next, previous)))
    } else {
      const rect = node.getBoundingClientRect()
      const previousCenter = midpoint(previous, other)
      const anchor = difference(previousCenter, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      const delta = difference(midpoint(next, other), previousCenter)
      const ratio = distance(next, other) / Math.max(1, distance(previous, other))
      setCamera((current) => panCamera(zoomCamera(current, current.scale * ratio, anchor, fitScale.current), delta))
    }
    return true
  }, [])

  const end = useCallback((id: number) => {
    const active = pointers.current
    if (active.delete(id) && !active.size) setDragging(false)
  }, [])

  useEffect(() => {
    const node = surface.current
    if (!node) return
    const relay = (event: Event) => {
      const { id, phase, x, y } = (event as CustomEvent<FramePointer>).detail
      if (phase === 'start') begin(id, { x, y })
      else if (phase === 'move') movePointer(id, { x, y }, node)
      else end(id)
    }
    node.addEventListener(workbenchFramePointer, relay)
    return () => node.removeEventListener(workbenchFramePointer, relay)
  }, [begin, movePointer, end])

  function move(event: PointerEvent<HTMLDivElement>) {
    if (movePointer(event.pointerId, point(event), event.currentTarget) && !event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  function stop(event: PointerEvent<HTMLDivElement>) {
    end(event.pointerId)
  }

  function zoomBy(amount: number) {
    fitted.current = false
    setCamera((current) => zoomCamera(current, current.scale + amount, origin, fitScale.current))
  }

  function trackDimensions(event: PointerEvent<HTMLDivElement>) {
    const target = event.target
    const specimen = target instanceof Element && target.closest('[data-specimen]')
    const managed = target instanceof Element && target.closest('[data-canon-preview-root], [data-canon-layer-dimensions]')
    const component = !managed && target instanceof Element ? target.closest(`[data-slot], ${interactive}`) ?? target : null
    setDimensionTarget(event.pointerType !== 'touch' && !event.buttons && !space && specimen
      && component instanceof HTMLElement && component !== specimen && component.tagName !== 'IFRAME'
      && event.currentTarget.contains(component) ? component : null)
  }

  return (
    <section aria-label="Preview canvas" data-workbench-viewport data-zoom={camera.scale} className={cn('relative min-h-0 min-w-0 overflow-hidden', className)}>
      <div ref={surface} tabIndex={0}
        className={cn('absolute inset-0 touch-none overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring', space && '[&_iframe]:pointer-events-none', dragging ? 'cursor-grabbing' : space && 'cursor-grab')}
        onPointerEnter={() => { hovered.current = true }}
        onPointerLeave={() => { hovered.current = false; setDimensionTarget(null) }}
        onPointerDown={(event) => { setDimensionTarget(null); start(event) }} onPointerMove={(event) => { move(event); trackDimensions(event) }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={(event) => { if (event.target === event.currentTarget) stop(event) }}
        onClickCapture={(event) => {
          const target = event.target
          if (!(target instanceof Element) || !event.currentTarget.contains(target)) return
          if (moved.current) {
            moved.current = false
            event.preventDefault()
            event.stopPropagation()
            return
          }
          if (target === surface.current || target === world.current || target.hasAttribute('data-specimen')) onEmptyClick?.()
        }}>
        <div ref={world} className="absolute top-1/2 left-1/2"
          style={{ width, height, transform: `translate(-50%, -50%) translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
          {children}
        </div>
        {dimensionTarget && surface.current && !dragging && !space &&
          <PreviewDimensions target={dimensionTarget} viewport={surface.current} camera={camera} />}
      </div>
      {overlay && (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-2">
          {overlay}
        </div>
      )}
      {zoomHost && createPortal(
        <div role="group" aria-label="Canvas zoom" className="flex items-center gap-2">
          <IconButton label="Zoom out" className="border-0 shadow-none" onClick={() => zoomBy(-0.1)}><MinusIcon aria-hidden="true" /></IconButton>
          <output className="text-center text-xs tabular-nums">{Math.round(camera.scale * 100)}%</output>
          <IconButton label="Zoom in" className="border-0 shadow-none" onClick={() => zoomBy(0.1)}><PlusIcon aria-hidden="true" /></IconButton>
          <Button size="sm" variant="ghost" className="border-0 text-muted-foreground shadow-none" aria-label="Fit preview" onClick={() => { fitted.current = true; fit() }}>Fit</Button>
        </div>,
        zoomHost,
      )}
    </section>
  )
}
