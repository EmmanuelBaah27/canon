export function sameColorValues(light: readonly string[], dark: readonly string[]) {
  return light.length > 0 && light.length === dark.length
    && light.every((color) => dark.includes(color))
}

const opacitySuffix = / l c h \/ ((?:\d+(?:\.\d+)?|\.\d+)%?)\)$/

export function colorOpacity(value: string) {
  const alpha = /^oklch\(from /.test(value) ? opacitySuffix.exec(value)?.[1] : undefined
  if (alpha === undefined) return undefined
  const percent = alpha.endsWith('%') ? parseFloat(alpha) : Number(alpha) * 100
  return Number(percent.toPrecision(12))
}

export function withColorOpacity(value: string, opacity: string) {
  const current = colorOpacity(value)
  if (current === undefined) return value
  const percent = Number(opacity)
  if (!opacity.trim() || !Number.isFinite(percent) || percent < 0 || percent > 100) return ''
  return percent === current ? value : value.replace(opacitySuffix, ` l c h / ${percent}%)`)
}
