import { expect, test } from 'vitest'
import { fitCamera, panCamera, zoomCamera } from './workbench-camera'

test('keeps the point under the pointer in place while zooming', () => {
  const camera = { x: 20, y: -30, scale: 0.75 }
  const next = zoomCamera(camera, 1.5, { x: 50, y: 60 }, 0.75)
  expect(next).toEqual({ x: -10, y: -120, scale: 1.5 })
})

test('pans in screen pixels and fits the whole preview at the center', () => {
  const fit = fitCamera(640, 420, 720, 420, 48)
  expect(fit).toEqual({ x: 0, y: 0, scale: 544 / 720 })
  expect(panCamera(fit, { x: -35, y: -45 })).toEqual({ x: -35, y: -45, scale: fit.scale })
  expect(fitCamera(120, 120, 720, 420, 48).scale).toBe(60 / 720)
})

test('starts at actual size when the preview already fits', () => {
  expect(fitCamera(720, 420, 720, 420, 48).scale).toBe(1)
  expect(fitCamera(760, 440, 720, 420, 48).scale).toBe(1)
  expect(fitCamera(719, 420, 720, 420, 48).scale).toBeLessThan(1)
})
