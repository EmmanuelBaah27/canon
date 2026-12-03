export type ColorEditor = 'Background' | 'Text' | 'Icon'
export type ColorProperty = ColorEditor | 'Border'
export type BorderEvidence = { semanticPalette?: boolean; original?: string; enabledColor?: string; themeColors?: Record<string, string>; choices: string[]; width?: number; primitives?: Record<string, string>; colors?: Partial<Record<ColorEditor, string>> }

export function primitiveBorderTrial(border: BorderEvidence, value: unknown) {
  if (typeof value !== 'string' || !border.primitives || !Object.hasOwn(border.primitives, value)) return
  return { primitive: value, value: border.primitives[value] }
}

export function colorOpacity(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined
}

export function sourceColorOpacity(token?: string) {
  const match = token?.match(/\/(\d+(?:\.\d+)?)$|\/\[(\d+(?:\.\d+)?)%\]$/)
  const alpha = match?.[1] ?? match?.[2]
  return alpha === undefined ? 100 : colorOpacity(Number(alpha)) ?? 100
}

export function colorPreview(border: BorderEvidence, values: Record<string, unknown>, property: ColorProperty) {
  const current = property === 'Border' ? border.original?.replace(/^border-/, '') : border.colors?.[property]
  const opacity = colorOpacity(values[`try${property}Opacity`])
  const trial = primitiveBorderTrial(border, values[`try${property}Color`])?.value
  if (!trial && (opacity === undefined || opacity === sourceColorOpacity(current))) return
  const token = current?.split('/')[0]
  const color = trial ?? (token && (border.themeColors?.[token]
    ?? (/^(?:white|black|transparent)$/.test(token) ? token : undefined)
    ?? (/^[a-z][\w-]*$/.test(token) ? `var(--color-${token}, var(--${token}))` : undefined)))
  const alpha = opacity ?? sourceColorOpacity(current)
  return color && (alpha === 100 ? color : `color-mix(in oklab, ${color} ${alpha}%, transparent)`)
}
