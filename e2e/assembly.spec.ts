import { expect, test, type Locator } from '@playwright/test'

const scene = 'section[aria-label="Обработка заявки"]'

test('assembles the load once in WebGL over three seconds without moving the card', async ({
  page,
}) => {
  const now = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./')
  const card = page.locator(scene)
  const canvas = card.locator('canvas')
  const image = card.locator('img')
  await expect(canvas).toBeVisible()
  expect(await canvas.evaluate((node: HTMLCanvasElement) => !!node.getContext('webgl'))).toBe(true)
  await expect(image).toBeHidden()
  const bounds = await canvas.boundingBox()
  // Count blue artwork, ignoring the pale background and subpixel text differences.
  async function readFrame(element: Locator) {
    const frame = await element.screenshot()
    const samples = await page.evaluate(async (png) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + png
      await img.decode()
      const { width, height } = img
      const ctx = new OffscreenCanvas(width, height).getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const { data } = ctx.getImageData(0, 0, width, height)
      let painted = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 2] - data[i] > 45) painted++
      }
      // Sample the exposed end of each board, accounting for object-fit: contain.
      const scale = Math.min(width / 360, height / 274)
      const ends = Array.from({ length: 9 }, (_, i) => {
        const x = Math.floor(width / 2 + (153 + i * 20 - 180) * scale)
        const y = Math.floor(height / 2 + (190 - i * 8 - 105) * scale)
        return data[(y * width + x) * 4]
      })
      return { area: painted / (width * height), ends }
    }, frame.toString('base64'))
    return { ...samples, frame }
  }
  await page.clock.fastForward(950)
  const pallet = await readFrame(canvas)
  expect(pallet.area).toBeGreaterThan(0.03)
  await page.clock.fastForward(1400)
  const pipes = await readFrame(canvas)
  expect(pipes.area).toBeGreaterThan(pallet.area + 0.05)
  await page.clock.fastForward(640)
  await expect(canvas).toBeVisible()
  const last = await readFrame(canvas)
  expect(last.area).toBeGreaterThan(pipes.area)
  await page.clock.fastForward(20)
  await expect(canvas).toHaveCount(0)
  await expect(image).toBeVisible()
  expect(await image.boundingBox()).toEqual(bounds)
  const still = await readFrame(image)
  expect(last.frame.equals(still.frame), 'Removing the canvas should not change any pixels').toBe(
    true,
  )
  for (const frame of [pallet, last]) {
    const difference = frame.ends.map((red, i) => Math.abs(red - still.ends[i]))
    expect(Math.max(...difference), 'All nine slat ends should already match the SVG').toBeLessThan(
      12,
    )
  }
  await page.clock.resume()
  await page.getByRole('button', { name: 'Все этапы обработки' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Подбор 7/10' }).click()
  await expect(card).toContainText('7 из 10')
  await expect(canvas).toHaveCount(0)
  await expect(image).toBeVisible()
})

for (const fallback of ['reduced motion', 'unavailable WebGL']) {
  test('shows the complete illustration with ' + fallback, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    if (fallback === 'reduced motion') {
      await page.emulateMedia({ reducedMotion: 'reduce' })
    } else {
      await page.addInitScript(() => {
        const prototype = HTMLCanvasElement.prototype
        prototype.getContext = new Proxy(prototype.getContext, {
          apply: (original, target, args) =>
            args[0].includes('webgl') ? null : Reflect.apply(original, target, args),
        })
      })
    }
    await page.goto('./')
    const card = page.locator(scene)
    await expect(card.locator('img')).toBeVisible({ timeout: 2000 })
    await expect(card.locator('canvas')).toHaveCount(0)
    expect(
      await card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0)
  })
}
