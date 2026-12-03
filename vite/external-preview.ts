import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { compile } from 'tailwindcss'
import { build } from 'vite'
import { collectRenderedLayers } from '../src/canon/rendered-layers.ts'
import { hitRenderedLayer } from '../src/canon/rendered-layer-hit.ts'
import { discoverColorEditors, importedColorPalette, importedSemanticColors, importedThemeColors } from '../src/canon/visual-source.ts'

export type ExternalSource = {
  root: string
  commit: string
  path: string
  exportName: string
  sources: Record<string, string>
  tokens: string[]
}

export async function externalPreview(snapshot: ExternalSource, source: string, catalog = false, stylesheetEdits: Record<string, string> = {}) {
  const { root, commit, path, exportName, tokens } = snapshot
  const pinned = (file: string) => execFileSync('git', ['show', `${commit}:${file}`], { cwd: root, encoding: 'utf8' })
  if (pinned('pnpm-lock.yaml') !== readFileSync(resolve(root, 'pnpm-lock.yaml'), 'utf8')) throw new Error('External preview requires the pinned dependency lockfile.')
  const packageRoot = path.startsWith('src/') ? '' : path.split('/src/')[0]
  const sourceDir = packageRoot ? packageRoot + '/src/' : 'src/'
  const packagePath = packageRoot ? packageRoot + '/package.json' : 'package.json'
  const packageJson = pinned(packagePath)
  if (packageJson !== readFileSync(resolve(root, packagePath), 'utf8')) throw new Error('External preview requires the pinned package manifest.')
  const manifest = JSON.parse(packageJson)
  const packages = new Set(['react', 'react-dom', ...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})])
  const files = { ...snapshot.sources, ...stylesheetEdits, [path]: source }
  const styles = tokens.filter((file) => file.endsWith('.css')).map(pinned).join('\n')
  if (!styles) throw new Error('The approved design system has no CSS theme for this preview.')
  const entry = resolve(root, packageRoot, 'src/__canon_preview__.tsx')
  const modulePath = resolve(root, path)
  const channel = randomBytes(16).toString('hex')
  const nonce = randomBytes(16).toString('hex')
  const output = await build({
    root, configFile: false, envFile: false, publicDir: false, logLevel: 'silent',
    css: { postcss: { plugins: [] } },
    oxc: { jsx: { runtime: 'automatic', development: false } },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [{
      name: 'canon-pinned-external-source',
      enforce: 'pre',
      resolveId(id, importer) {
        if (id === entry || id === modulePath) return id
        if (!importer || !importer.startsWith(root + '/') || importer.includes('/node_modules/')) return
        if (id.startsWith('@/') || id.startsWith('.')) {
          const base = id.startsWith('@/') ? resolve(root, packageRoot, 'src', id.slice(2)) : resolve(dirname(importer), id)
          const file = [base, base + '.tsx', base + '.ts', base + '/index.ts'].find((candidate) => {
            const cssModule = candidate.endsWith('.module.css')
            if (!candidate.startsWith(root + '/') || (!/\.[jt]sx?$/.test(candidate) && !cssModule)) return false
            const relative = posix.normalize(candidate.slice(root.length + 1))
            if (Object.hasOwn(files, relative)) return true
            if ((!id.startsWith('@/') && !cssModule) || !relative.startsWith(sourceDir)) return false
            const entry = execFileSync('git', ['ls-tree', commit, '--', relative], { cwd: root, encoding: 'utf8' })
            if (!/^100(?:644|755) blob [a-f\d]+\t/.test(entry)) return false
            files[relative] = pinned(relative)
            return true
          })
          if (!file) this.error(`Missing pinned dependency: ${id}`)
          return file
        }
        const packageName = id.split('/').slice(0, id.startsWith('@') ? 2 : 1).join('/')
        if (!/^(?:@[\w-]+\/)?[\w.-]+(?:\/[\w.-]+)*$/.test(id) || id.split('/').some((part) => part === '.' || part === '..') || !packages.has(packageName)) {
          this.error(`External preview cannot bundle this dependency: ${id}`)
        }
      },
      load(id) {
        if (id === entry) return `
          import { createElement } from 'react';
          import { createRoot } from 'react-dom/client';
          import * as components from ${JSON.stringify(modulePath)};
          const Component = components[${JSON.stringify(exportName)}];
          const isTooltip = ${JSON.stringify(path)} === 'src/components/ui/tooltip.tsx';
          const isDialog = ${JSON.stringify(path)} === 'src/components/ui/dialog.tsx';
          const isDropdown = ${JSON.stringify(path)} === 'src/components/ui/dropdown-menu.tsx';
          const portalSlot = isTooltip ? 'tooltip-content' : isDialog ? 'dialog-content' : isDropdown ? 'dropdown-menu-content' : '';
          const example = (props) => {
            const { style, ...rootProps } = props;
            const h = createElement;
            const overlayProps = { ...rootProps, open: previewOpen, onOpenChange: (open) => {
              previewOpen = open;
              root.render(example(props));
            } };
            if (isTooltip) {
              return h(components.TooltipProvider, null,
                h(Component, { ...overlayProps }, h(components.TooltipTrigger, null, ${catalog} ? 'Info' : 'Tooltip trigger'),
                  h(components.TooltipContent, { style, 'data-open': previewOpen ? '' : undefined }, 'Tooltip preview')));
            }
            if (isDialog) {
              return h(Component, { ...overlayProps }, h(components.DialogTrigger, { hidden: ${catalog} }, 'Open dialog'),
                h(components.DialogContent, {
                  style,
                  className: ${catalog} ? 'p-4 pr-10' : undefined,
                  onOpenAutoFocus: ${catalog} ? (event) => event.preventDefault() : undefined,
                }, h('div', { className: ${catalog} ? undefined : 'flex flex-col gap-1 p-4 pr-12' },
                  h(components.DialogTitle, null, 'Dialog preview'),
                  h(components.DialogDescription, null, ${catalog} ? 'Example content.' : 'Example dialog content.'))));
            }
            if (${JSON.stringify(path)} === 'src/components/ui/toggle-group.tsx') {
              return h(Component, { type: 'single', defaultValue: 'first', ...props },
                h(components.ToggleGroupItem, { value: 'first' }, 'First'),
                h(components.ToggleGroupItem, { value: 'second' }, 'Second'));
            }
            if (isDropdown) {
              return h(Component, { modal: false, ...overlayProps }, h(components.DropdownMenuTrigger, null, 'Open menu'),
                h(components.DropdownMenuContent, { style }, h(components.DropdownMenuItem, null, 'Menu item')));
            }
            return h(Component, props);
          };
          const channel = ${JSON.stringify(channel)};
          const target = document.getElementById('preview');
          const root = createRoot(target);
          const collectLayers = (${collectRenderedLayers.toString()});
          const hitLayer = (${hitRenderedLayer.toString()});
          const previewRoots = () => {
            if (!portalSlot) return Array.from(target.children);
            return Array.from(document.querySelectorAll('[data-slot="' + portalSlot + '"]'));
          };
          let describeLayers = false;
          let describeBounds = false;
          let previewOpen = true;
          let configuredOpen;
          const publishBounds = (pointer) => {
            if (!describeBounds) return;
            let layer;
            if (pointer?.type === 'pointermove' && pointer.pointerType !== 'touch' && !pointer.buttons) {
              const roots = previewOpen ? previewRoots() : [];
              hitLayer(collectLayers, roots, 'root', pointer, (node) => { layer = node; });
              layer ??= roots.find((root) => root.contains(pointer.target));
            }
            const element = layer instanceof Element ? layer : layer?.parentElement;
            const range = layer?.nodeType === Node.TEXT_NODE ? document.createRange() : null;
            range?.selectNodeContents(layer);
            const rect = (range ?? element)?.getBoundingClientRect();
            const hovered = Boolean(rect?.width && rect?.height);
            parent.postMessage({ type: 'canon-preview-bounds', channel, hovered, bounds: rect && {
              x: rect.left, y: rect.top, width: rect.width, height: rect.height,
              layoutWidth: (!range && element.offsetWidth) || Math.round(rect.width),
              layoutHeight: (!range && element.offsetHeight) || Math.round(rect.height),
            } }, '*');
          };
          const publishLayers = () => {
            publishBounds();
            const roots = previewRoots();
            if (portalSlot && previewOpen && !roots.length) return;
            if (describeLayers) parent.postMessage({ type: 'canon-rendered-layers', channel,
              rendered: target.hasChildNodes(), layers: collectLayers(roots, 'root', (node) => getComputedStyle(node).display !== 'none') }, '*');
          };
          const layerObserver = new MutationObserver(publishLayers);
          const previewHost = portalSlot ? document.body : target;
          layerObserver.observe(previewHost, { subtree: true, childList: true, characterData: true, attributes: true });
          layerObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
          addEventListener('resize', publishLayers);
          document.addEventListener('pointermove', publishBounds);
          document.addEventListener('pointerleave', () => publishBounds());
          document.addEventListener('animationend', () => publishBounds());
          let gestures = false;
          let space = false;
          let dragged = false;
          previewHost.addEventListener('click', (event) => {
            if (!describeLayers || dragged || space) return;
            const id = hitLayer(collectLayers, previewRoots(), 'root', event);
            if (id) parent.postMessage({ type: 'canon-select-layer', channel, id }, '*');
          });
          const pointers = new Map();
          const interactive = 'button, a, input, select, textarea, [contenteditable], [role="slider"], [role="menuitem"]';
          const relayPointer = (event, phase) => parent.postMessage({
            type: 'canon-camera-pointer', channel, phase, id: event.pointerId, x: event.clientX, y: event.clientY,
          }, '*');
          addEventListener('wheel', (event) => {
            if (!gestures) return;
            event.preventDefault();
            parent.postMessage({ type: 'canon-camera-wheel', channel, x: event.clientX, y: event.clientY,
              mode: event.deltaMode, dx: event.deltaX, dy: event.deltaY, zoom: event.ctrlKey || event.metaKey }, '*');
          }, { passive: false });
          addEventListener('keydown', (event) => {
            if (!gestures || event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey
              || event.target?.closest?.(interactive)) return;
            event.preventDefault();
            space = true;
          });
          addEventListener('keyup', (event) => { if (event.code === 'Space') space = false; });
          addEventListener('blur', () => { space = false; });
          addEventListener('pointerdown', (event) => {
            if (!pointers.size) dragged = false;
            if (!gestures || pointers.size >= 2 || event.target?.closest?.(interactive)
              || (event.pointerType === 'mouse' && (!space || event.button !== 0))) return;
            pointers.set(event.pointerId, [event.clientX, event.clientY]);
            if (event.pointerType === 'mouse') {
              event.preventDefault();
              document.documentElement.setPointerCapture(event.pointerId);
            }
            relayPointer(event, 'start');
          });
          addEventListener('pointermove', (event) => {
            const origin = pointers.get(event.pointerId);
            if (!origin) return;
            if (!dragged && pointers.size === 1 && Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) < 4) return;
            dragged = true;
            if (!document.documentElement.hasPointerCapture(event.pointerId)) document.documentElement.setPointerCapture(event.pointerId);
            relayPointer(event, 'move');
          });
          const stop = (event) => { if (pointers.delete(event.pointerId)) relayPointer(event, 'stop'); };
          addEventListener('pointerup', stop);
          addEventListener('pointercancel', stop);
          addEventListener('lostpointercapture', (event) => { if (event.target === document.documentElement) stop(event); });
          addEventListener('click', (event) => {
            if (!dragged) return;
            dragged = false;
            event.preventDefault();
            event.stopPropagation();
          }, true);
          addEventListener('message', ({source, data}) => {
            if(source !== parent || data?.channel !== channel || data?.type !== 'canon-props') return;
            document.documentElement.classList.toggle('dark', Boolean(data.dark));
            gestures = Boolean(data.gestures);
            describeLayers = Boolean(data.describeLayers);
            describeBounds = Boolean(data.describeBounds);
            const nextOpen = data.props?.open !== false;
            if (nextOpen !== configuredOpen) {
              configuredOpen = nextOpen;
              previewOpen = nextOpen;
            }
            document.documentElement.style.touchAction = gestures ? 'none' : '';
            root.render(example(data.props));
          });
          addEventListener('error', () => parent.postMessage({ type: 'canon-preview-error', channel }, '*'));
          parent.postMessage({ type: 'canon-ready', channel }, '*');
        `
        if (id.startsWith(root + '/') && !id.includes('/node_modules/')) {
          const file = id.slice(root.length + 1)
          if (Object.hasOwn(files, file)) {
            const content = files[file]
            // Keep CSS modules self-contained inside the pinned preview bundle.
            if (file.endsWith('.module.css') && /[@\\]|\b(?:url\s*\(|composes\s*:)/i.test(content)) {
              this.error(`External preview requires a self-contained CSS module: ${file}`)
            }
            return content
          }
          this.error(`External preview cannot read unpinned source: ${file}`)
        }
      },
    }],
    build: { write: false, minify: true, lib: { entry, name: 'CanonPreview', cssFileName: 'canon-preview', formats: ['iife'] } },
  })
  const result = Array.isArray(output) ? output[0] : output
  if (!('output' in result)) throw new Error('External preview did not produce a browser bundle.')
  const code = result.output.find((chunk) => chunk.type === 'chunk')
  if (!code || code.type !== 'chunk') throw new Error('External preview has no entry module.')
  const compiler = await compile(/@import\s+["']tailwindcss["']/.test(styles) ? styles : '@import "tailwindcss";\n' + styles, {
    loadStylesheet(id) {
      if (id === 'shadcn/tailwind.css' && packages.has('shadcn')) {
        return Promise.resolve({ path: id, base: root, content: readFileSync(resolve(root, 'node_modules/shadcn/dist/tailwind.css'), 'utf8') })
      }
      if (packages.has(id) && /^@fontsource-variable\/(?:inter|jetbrains-mono|geist-mono)$/.test(id)) {
        const directory = resolve(root, 'node_modules', id)
        const content = readFileSync(resolve(directory, 'index.css'), 'utf8')
          .replace(/url\(\.\/files\/([\w-]+\.woff2)\)/g, (_, name) =>
            `url(data:font/woff2;base64,${readFileSync(resolve(directory, 'files', name)).toString('base64')})`)
        return Promise.resolve({ path: id, base: root, content })
      }
      if (!['tailwindcss', 'tailwindcss/theme.css', 'tailwindcss/preflight.css', 'tailwindcss/utilities.css', 'tw-animate-css'].includes(id)) {
        throw new Error(`External CSS import is not supported: ${id}`)
      }
      const file = id === 'tailwindcss' ? 'tailwindcss/index.css' : id === 'tw-animate-css' ? 'tw-animate-css/dist/tw-animate.css' : id
      return Promise.resolve({ path: file, base: root, content: readFileSync(resolve(root, 'node_modules', file), 'utf8').replace(/@import "\.\/(theme|preflight|utilities)\.css"/g, '@import "tailwindcss/$1.css"') })
    },
  })
  const candidates = Object.values(files).flatMap((value) => value.match(/[\w!:[\]()./%=-]+/g) ?? [])
  const moduleCss = result.output.flatMap((asset) =>
    asset.type === 'asset' && asset.fileName.endsWith('.css') ? [String(asset.source)] : []).join('\n')
  const css = compiler.build([...new Set([...candidates, 'h-10', 'w-full', 'border-0', ...(path === 'src/components/ui/dialog.tsx' ? ['flex', 'flex-col', 'gap-1', 'p-4', 'pr-10', 'pr-12'] : [])])])
    + '\n' + moduleCss
    + '\nhtml, body { background-color: transparent; }'
    + '\n#preview { min-height: 100vh; display: flex; align-items: center; justify-content: center; }'
    + (catalog ? '\n:root { --catalog-safe-space: calc(var(--spacing, .25rem) * 6); }'
      + '\n#preview { padding: var(--catalog-safe-space); }'
      + '\n#preview [data-slot="dropdown-menu-trigger"] { visibility: hidden; }'
      + '\n[data-radix-popper-content-wrapper]:has(> [data-slot="dropdown-menu-content"]) { inset: 50% auto auto 50% !important; transform: translate(-50%, -50%) !important; }'
      + '\n#preview:has([data-slot="tooltip-trigger"]) { align-items: end; padding-block-end: 25vh; }'
      + '\n[data-slot="dialog-content"] { top: 50%; translate: -50% -50%; width: max-content; max-width: calc(100% - 2 * var(--catalog-safe-space)); }'
      : '\n#preview:has(> [data-slot="slider"]) { max-width: 16rem; margin-inline: auto; }')
  const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><style>${css.replace(/<\/style/gi, '<\\/style')}</style><div id="preview"></div><script nonce="${nonce}">${code.code.replace(/<\/script/gi, '<\\/script')}</script>`
  return {
    html, channel,
    borderFor(config: Parameters<typeof discoverColorEditors>[2], ownedSource = source) {
      const evidence = discoverColorEditors(ownedSource, styles, config)
      const primitives = importedColorPalette(styles, config?.dark)
      const semanticPalette = !Object.keys(primitives).length
      return evidence && { ...evidence, semanticPalette, primitives: semanticPalette ? importedSemanticColors(styles, config?.dark) : primitives, themeColors: importedThemeColors(styles, config?.dark) }
    },
  }
}
