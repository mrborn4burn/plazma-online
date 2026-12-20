import { expect, test } from '@playwright/test'

test('renders headings, product text and amounts in the supplied fonts', async ({ page }) => {
  const session = await page.context().newCDPSession(page)
  await session.send('DOM.enable')
  await session.send('CSS.enable')
  await page.goto('./')
  await page.getByRole('heading', { name: /Заявка №/ }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  const { root } = await session.send('DOM.getDocument')
  // A loaded face can still be unused if the browser has committed to a fallback.
  for (const [selector, family] of [
    ['h1', 'Manrope'],
    ['section[aria-label="Стоимость и оплата"] p:first-of-type', 'Manrope'],
    ['tbody tr:first-child th[scope="row"]', 'Inter'],
    ['tbody tr:first-child td:nth-child(6)', 'Inter'],
  ]) {
    const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector })
    const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId })
    expect(fonts.length, selector).toBeGreaterThan(0)
    for (const font of fonts) {
      expect(font.isCustomFont, selector).toBe(true)
      expect(font.familyName, selector).toContain(family)
    }
  }
})

for (const width of [390, 1440]) {
  test(
    'keeps the initial text and controls stable on a cold load at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      // A slow font response must not move already painted text or controls.
      await page.route('**/*.woff2', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600))
        await route.continue()
      })
      await page.goto('./')
      await page.getByRole('heading', { name: /Заявка №/ }).waitFor()
      const result = await page.evaluate(async () => {
        const shifts: number[] = []
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) shifts.push(entry.startTime)
        })
        observer.observe({ type: 'layout-shift', buffered: true })
        await document.fonts.ready
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        observer.disconnect()
        const faces = [...document.fonts].filter((face) => face.status === 'loaded')
        return { shifts, families: [...new Set(faces.map((face) => face.family))].sort() }
      })
      expect(result.shifts).toEqual([])
      expect(result.families).toEqual(['Inter Variable', 'Manrope Variable'])
    },
  )
}
