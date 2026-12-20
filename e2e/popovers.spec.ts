import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await page.getByRole('heading', { name: /Заявка №/ }).waitFor()
})

test('desktop panels open at the invoking control and switch with one click', async ({ page }) => {
  const payer = page.getByRole('button', { name: /Реквизиты/ })
  const help = page.getByRole('button', { name: 'Все этапы обработки' })
  const panel = page.getByRole('dialog')
  await expect(help.locator('svg')).toHaveCSS('width', '22px')
  await payer.click()
  await expect(panel).toHaveAccessibleName('Реквизиты плательщика')
  await expect(panel).toHaveCSS('opacity', '1')
  await expect(page.locator(':modal')).toHaveCount(0)
  await expect(page.locator(':popover-open')).toHaveCount(1)
  const top = (await payer.boundingBox())!
  const details = (await panel.boundingBox())!
  expect(details.y - top.y - top.height).toBeGreaterThanOrEqual(0)
  expect(details.y - top.y - top.height).toBeLessThan(20)
  expect(Math.abs(top.x + top.width - details.x - details.width)).toBeLessThan(2)
  const download = (await page.getByRole('button', { name: /Скачать счёт/ }).boundingBox())!
  expect(details.y + details.height).toBeLessThan(download.y)
  await help.click()
  await expect(panel).toHaveAccessibleName('Этапы обработки')
  await expect(help).toHaveAttribute('aria-expanded', 'true')
  await expect(payer).toHaveAttribute('aria-expanded', 'false')
  await expect(panel).toHaveCSS('opacity', '1')
  const trigger = (await help.boundingBox())!
  const steps = (await panel.boundingBox())!
  expect(steps.x - trigger.x - trigger.width).toBeGreaterThanOrEqual(0)
  expect(steps.x - trigger.x - trigger.width).toBeLessThan(20)
  expect(steps.y).toBeLessThan(trigger.y + trigger.height / 2)
  await help.click()
  await expect(panel).toHaveCount(0)
  await expect(help).toHaveAttribute('aria-expanded', 'false')
})

test('scroll keeps the panel anchored, then dismisses it when the control leaves', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 620 })
  const help = page.getByRole('button', { name: 'Все этапы обработки' })
  const panel = page.getByRole('dialog')
  await help.click()
  await expect(panel).toHaveCSS('opacity', '1')
  await expect(panel).toBeInViewport({ ratio: 0.99 })
  // A short window can pin the panel to the bottom edge. Its pointer still follows the button.
  const pointerY = () =>
    panel.evaluate((el) => {
      const arrow = getComputedStyle(el, '::before')
      return el.getBoundingClientRect().top + parseFloat(arrow.top) + parseFloat(arrow.height) / 2
    })
  const before = await pointerY()
  await page.mouse.move(50, 350)
  await page.mouse.wheel(0, 60)
  await expect.poll(pointerY).toBeCloseTo(before - 60, 0)
  await expect(panel).toBeInViewport({ ratio: 0.99 })
  await page.mouse.wheel(0, 280)
  await expect(panel).toHaveCount(0)
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(250)
})

test('tab exits to the next control in the page, even when the panel is at the end of the DOM', async ({
  page,
}) => {
  const payer = page.getByRole('button', { name: /Реквизиты/ })
  await payer.press('Enter')
  await expect(page.getByRole('button', { name: 'Закрыть' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Скопировать номер заявки' })).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the selected stage stays in view even on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 410 })
  await page.getByRole('button', { name: 'Отгрузка', exact: true }).click()
  await page.getByRole('button', { name: 'Все этапы обработки' }).click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('button', { name: /^Отгрузка/ })).toBeInViewport({ ratio: 0.99 })
})

test('desktop popovers pass automated accessibility checks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const name of [/Реквизиты/, /Все этапы обработки/]) {
    await page.getByRole('button', { name }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(audit.violations.map((rule) => [rule.id, rule.nodes[0].failureSummary])).toEqual([])
  }
})

test('outside controls stay usable and Escape returns focus to the help button', async ({
  page,
}) => {
  const help = page.getByRole('button', { name: 'Все этапы обработки' })
  const panel = page.getByRole('dialog')
  await help.focus()
  await page.keyboard.press('Enter')
  await expect(panel.locator('[aria-current="step"]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(help).toBeFocused()
  await page.getByRole('button', { name: /Реквизиты/ }).click()
  const search = page.getByRole('searchbox')
  await search.click({ timeout: 2500 })
  await expect(panel).toHaveCount(0)
  await expect(search).toBeFocused()
})

test('an open panel adapts across desktop and phone sizes without losing a stage', async ({
  page,
}) => {
  const help = page.getByRole('button', { name: 'Все этапы обработки' })
  await help.click()
  for (const width of [960, 760, 375, 320, 1152]) {
    await page.setViewportSize({ width, height: 560 })
    const mobile = width <= 740
    const panel = page.getByRole('dialog')
    await expect(page.locator(mobile ? ':modal' : ':popover-open')).toHaveCount(1)
    await expect(panel).toBeInViewport({ ratio: 0.99 })
    await expect(panel.getByRole('listitem')).toHaveCount(6)
  }
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Отгрузка/ })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Заказ отгружен' })).toBeVisible()
  await expect(help).toBeFocused()
})
