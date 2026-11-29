import { useEffect, useRef } from 'react'
import { useTheme } from '@/lab/hooks'

export type FramePreview = { html: string; channel: string }

export function ExternalPreviewFrame({ frame, props }: { frame: FramePreview; props: Record<string, unknown> }) {
  const node = useRef<HTMLIFrameElement>(null)
  const { dark } = useTheme()
  const publish = () => {
    node.current?.contentWindow?.postMessage({ channel: frame.channel, type: 'canon-props', dark, props }, '*')
  }
  useEffect(publish, [frame.channel, dark, props])
  return <iframe ref={node} title="Imported component preview" sandbox="allow-scripts"
    srcDoc={frame.html} onLoad={publish} className="h-24 w-full border-0" />
}
