import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stages = ['Получена', 'Подбор 7/10', 'Подбор 9/10', 'Предложение', 'Сборка', 'Отгрузка']

test('keeps the summary, stage controls and payment action in place as content changes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const order = page.getByRole('region', { name: 'Обработка заявки' })
  const bill = page.getByRole('region', { name: 'Стоимость и оплата' })
  const bar = order.getByRole('list')
  await expect(order.locator('img')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const elements = [
    order,
    order.locator('img'),
    order.getByRole('button', { name: 'Все этапы обработки' }),
    order.getByRole('progressbar'),
    bar,
    bill,
    bill.locator(':scope > :last-child'),
  ]
  const layout = () => Promise.all(elements.map((element) => element.boundingBox()))
  for (const [width, scale = 1] of [
    [1440],
    [961],
    [768],
    [390],
    [375],
    [320],
    [390, 2],
    [320, 2],
  ]) {
    await page.setViewportSize({ width, height: 1200 })
    await page.evaluate((scale) => {
      document.documentElement.style.fontSize = 100 * scale + '%'
    }, scale)
    const baseline = await layout()
    for (const i of [1, 0, 1, 2, 3, 4, 5, 4, 3, 2]) {
      await bar.getByRole('button', { name: stages[i], exact: true }).click()
      expect(await layout(), stages[i] + ' at ' + width + ' × ' + scale).toEqual(baseline)
    }
  }
})

for (const width of [1440, 375, 320]) {
  test(
    'clicks through all stages on the timeline in both directions at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 740 })
      await page.goto('./')
      const bar = page.getByRole('list', { name: 'Этапы обработки' })
      const step = (name: string) => bar.getByRole('button', { name, exact: true })
      await expect(step(stages[2])).toHaveAttribute('aria-current', 'step')
      await expect(page.getByText('Демо-сценарий')).toHaveCount(0)
      for (const i of [1, 0, 1, 2, 3, 4, 5, 4, 3, 2]) {
        await step(stages[i]).click()
        await expect(step(stages[i])).toHaveAttribute('aria-current', 'step')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuenow',
          String([0, 7, 9, 10, 10, 10][i]),
        )
        const bill = page.getByRole('region', { name: 'Стоимость и оплата' })
        await expect(bill).not.toContainText('Оплата пока не требуется')
        await expect(bill.getByRole('button', { name: /Скачать счёт/ })).toHaveCount(
          i === 2 ? 1 : 0,
        )
        await expect(bill.getByText('Оплачено', { exact: true })).toHaveCount(i >= 4 ? 1 : 0)
      }
    },
  )
}

for (const width of [1440, 320]) {
  test(
    'guides each click, supports back, finishes and restores the order at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 690 })
      await page.goto('./')
      const open = page.getByRole('button', { name: 'Обучающий тур' })
      const tour = page.getByRole('region', { name: 'Обучающий тур' })
      const bar = page.getByRole('list', { name: 'Этапы обработки' })
      const current = bar.locator('[aria-current="step"]')
      await open.click()
      for (const [i, label] of stages.entries()) {
        await expect(current).toHaveText(label)
        await expect(tour).toContainText('Шаг ' + (i + 1) + ' из 6')
        await expect(tour).toHaveCSS('position', 'absolute')
        const spotlight = bar.locator('[data-highlighted="true"]')
        await expect(spotlight).toHaveText(stages[i + 1] ?? label)
        const button = (await spotlight.boundingBox())!
        const hint = (await tour.boundingBox())!
        expect(hint.y >= button.y + button.height || hint.y + hint.height <= button.y).toBe(true)
        await expect(tour).toBeInViewport({ ratio: 1 })
        const next = stages[i + 1]
        const target = next
          ? bar.getByRole('button', { name: next, exact: true })
          : tour.getByRole('button', { name: 'Завершить тур' })
        await expect(target).toBeFocused()
        await expect(target).toBeInViewport({ ratio: 1 })
        await expect(target).toHaveAttribute('aria-describedby', 'tour-tip')
        if (next) await expect(tour).toContainText('«' + next + '»')
        if (i === 2) {
          await tour.getByRole('button', { name: 'Назад' }).click()
          await expect(current).toHaveText(stages[1])
          await page.keyboard.press('Enter')
          await expect(current).toHaveText(label)
          await expect(page.getByRole('button', { name: /Скачать счёт/ })).toBeVisible()
          const audit = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
          expect(audit.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        if (width === 320) await target.click()
        else await page.keyboard.press('Enter')
      }
      await expect(tour).toHaveCount(0)
      await expect(current).toHaveText('Подбор 9/10')
      await expect(open).toBeFocused()
    },
  )
}

test('the tour can be dismissed and replayed from a different stage', async ({ page }) => {
  await page.goto('./')
  const bar = page.getByRole('list', { name: 'Этапы обработки' })
  await bar.getByRole('button', { name: 'Сборка' }).click()
  const open = page.getByRole('button', { name: 'Обучающий тур' })
  for (const exit of ['Escape', 'click']) {
    await open.click()
    await expect(bar.locator('[aria-current="step"]')).toHaveText('Получена')
    await page.getByRole('button', { name: 'Все этапы обработки' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const close = page.getByRole('button', { name: 'Выйти из тура' })
    await expect(close).toBeVisible()
    if (exit === 'Escape') await page.keyboard.press('Escape')
    else await close.click()
    await expect(open).toBeFocused()
    await expect(bar.locator('[aria-current="step"]')).toHaveText('Сборка')
  }
})

test('the spotlight follows the stage without pushing down the order or covering the list on scroll', async ({
  page,
}) => {
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const list = page.getByRole('region', { name: 'Состав заявки' })
  const before = await list.boundingBox()
  await page.getByRole('button', { name: 'Обучающий тур' }).click()
  const stage = page.getByRole('list', { name: 'Этапы обработки' })
  await stage.getByRole('button', { name: 'Подбор 9/10' }).click()
  expect((await list.boundingBox())!.y).toEqual(before!.y)
  const target = stage.locator('[data-highlighted]')
  await expect(target).not.toHaveCSS('box-shadow', 'none')
  await page.evaluate(() => window.scrollTo(0, 750))
  await expect(target).toHaveCSS('box-shadow', 'none')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(target).not.toHaveCSS('box-shadow', 'none')
  await page.setViewportSize({ width: 375, height: 667 })
  const tip = page.getByRole('region', { name: 'Обучающий тур' })
  await expect(tip).toHaveAttribute('data-side', 'above')
  await expect(tip).toBeInViewport({ ratio: 1 })
  await tip.getByRole('button', { name: 'Закрыть тур' }).click()
  await expect(tip).toHaveCount(0)
  await expect(target).toHaveCount(0)
})
