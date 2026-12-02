import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs'
import { expect, test } from 'playwright/test'

test('renders an approved Canon draft using its pre-migration stylesheet', async ({ page, request }) => {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const commit = '21ba71a0f48a2809a54728fd785502b2463cefe1'
  try { git('cat-file', '-e', commit + '^{commit}') } catch {
    test.skip(true, 'The pre-migration commit is not in this checkout.')
  }
  const root = realpathSync('.')
  const hash = (value: string) => createHash('sha256').update(value).digest('hex')
  const repositoryId = hash('local:' + root).slice(0, 24)
  const directory = root + '/.canon/cache/design-approvals'
  const file = directory + '/' + hash(JSON.stringify([repositoryId, commit])) + '.json'
  const payload = { repositoryId, commit, path: 'src/components/ui/button.tsx', exportName: 'Button' }
  const preview = (data: typeof payload) => request.post('/__lab/draft/preview-module', { data })
  let created = false

  try {
    if (!existsSync(file)) {
      expect(await (await preview(payload)).json()).toEqual({})
      mkdirSync(directory, { recursive: true })
      writeFileSync(file, JSON.stringify({
        repositoryId, sourceCommit: commit, approvedAt: new Date().toISOString(),
        manifest: JSON.parse(git('show', commit + ':canon.design-system.json')),
      }), { flag: 'wx', mode: 0o600 })
      created = true
    }
    const response = await preview(payload)
    expect(response.ok(), await response.text()).toBe(true)
    const { frame } = await response.json()
    expect(frame?.html).toBeTruthy()
    expect(await (await preview({ ...payload, repositoryId: 'wrong-repository' })).json()).toEqual({})

    await page.goto('/')
    await page.evaluate(({ html, channel }) => {
      const iframe = document.createElement('iframe')
      iframe.id = 'pinned-preview-test'
      iframe.sandbox.add('allow-scripts')
      iframe.srcdoc = html
      addEventListener('message', ({ source, data }) => {
        if (source === iframe.contentWindow && data.channel === channel && data.type === 'canon-ready') {
          iframe.contentWindow?.postMessage({ type: 'canon-props', channel, props: { children: 'Pinned button' } }, '*')
        }
      })
      document.body.append(iframe)
    }, frame)
    const button = page.frameLocator('#pinned-preview-test').getByRole('button', { name: 'Pinned button' })
    await expect(button).toHaveCSS('background-color', 'oklch(0.24 0.0036 70)')
    await button.evaluate((element) => { element.style.transition = 'none' })
    await page.locator('#pinned-preview-test').evaluate((iframe: HTMLIFrameElement, channel) => {
      iframe.contentWindow?.postMessage({ type: 'canon-props', channel, dark: true, props: { children: 'Pinned button' } }, '*')
    }, frame.channel)
    await expect(page.frameLocator('#pinned-preview-test').locator('html')).toHaveClass('dark')
    await expect(button).toHaveCSS('background-color', 'oklch(0.985 0 0)')
    expect((await (await preview({ ...payload, commit: git('rev-parse', 'HEAD') })).json()).previewModule).toBeTruthy()
  } finally {
    if (created) unlinkSync(file)
  }
})
