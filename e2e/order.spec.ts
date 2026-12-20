import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: /Заявка №\s*853933/ })).toBeVisible()
})

test('opens the reference order, filters without recalculation, searches and recovers', async ({
  page,
}) => {
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(10)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '9')
  await page.getByRole('button', { name: /Ожидают подбора/ }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Тройник DN160/110 45°')
  await expect(rows).toContainText('Ожидает подбора')
  await expect(rows).not.toContainText('₽')
  await expect(page.getByText(/131\s786\s₽/).first()).toBeVisible()
  await page.getByRole('searchbox').fill('Sinikon')
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await expect(rows).toHaveCount(10)
  await page.getByRole('searchbox').fill('demo-009')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Клапан')
})

test('shows payer details with keyboard, returns focus on Escape', async ({ page }) => {
  const opener = page.getByRole('button', { name: /ООО Учебный покупатель/ })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('0000000000')
  await expect(dialog).toContainText('buyer@example.com')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('switches scenarios with the correct invoice and amount, can return to original data', async ({
  page,
}) => {
  for (const [label, cost] of [
    ['Получена', 'Пока не рассчитан'],
    ['Подбор 7/10', '65 844'],
    ['Предложение', '137 386'],
    ['Подбор 9/10', '131 786'],
  ]) {
    await page.getByRole('button', { name: 'Все этапы обработки' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp(label) })
      .click()
    await expect(page.locator('main')).toContainText(cost)
    await expect(page.getByRole('button', { name: /Скачать счёт/ })).toHaveCount(
      label === 'Подбор 9/10' ? 1 : 0,
    )
  }
})

for (const width of [390, 1280]) {
  test('real PDF file at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 })
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: /Скачать счёт/ }).click()
    const file = await downloading
    expect(file.suggestedFilename()).toBe('invoice-demo.pdf')
    expect(
      (await readFile(await file.path())).equals(
        await readFile('public/materials/invoice-demo.pdf'),
      ),
    ).toBe(true)
  })
}

test('handles missing file and allows retry', async ({ page }) => {
  await page.route('**/invoice-demo.pdf', (route) => route.fulfill({ body: '<html>404</html>' }))
  await page.getByRole('button', { name: /Скачать счёт/ }).click()
  await expect(page.getByRole('alert')).toContainText('Не удалось')
  await expect(page.getByRole('button', { name: /Скачать счёт/ })).toBeEnabled()
})

test('responsive layout preserves the list, content stays within viewport', async ({ page }) => {
  for (const width of [320, 360, 375, 390, 430, 600, 768, 900, 1024, 1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(() => document.fonts.ready)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBeLessThanOrEqual(width)
    await expect(
      page.getByText('Ожидает подбора', { exact: true }).filter({ visible: true }),
    ).toHaveCount(1)
    if (width <= 768) {
      await expect(page.getByRole('table')).toHaveCount(0)
      await expect(page.getByRole('article')).toHaveCount(10)
    }
  }
})
test('no automatic WCAG A or AA findings on desktop and mobile', async ({ page }) => {
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      result.violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target).slice(0, 2),
        v.nodes[0].failureSummary,
      ]),
    ).toEqual([])
  }
})

test('all stages are explained on a phone, including the next step', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.getByRole('button', { name: 'Все этапы обработки' }).click({ timeout: 2000 })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('listitem')).toHaveCount(6)
  await expect(dialog.locator('[aria-current=step]')).toContainText('Подбор 9/10')
  await expect(dialog).toContainText('Отгрузка')
  await page.keyboard.press('Escape')
})

test('switches every scenario on small devices without overflowing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 730 })
  for (const option of ['Получена', 'Подбор 7/10', 'Предложение', 'Подбор 9/10']) {
    await page.getByRole('button', { name: 'Все этапы обработки' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp(option) })
      .click()
    await expect(page.getByRole('article')).toHaveCount(10)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    expect(
      await page
        .locator('main section')
        .first()
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
  }
})

test('column labels stay aligned at the top of the viewport during table scroll', async ({
  page,
}) => {
  for (const width of [961, 1440]) {
    await page.setViewportSize({ width, height: 640 })
    await page.evaluate(() => document.fonts.ready)
    const labels = page.getByRole('columnheader')
    await expect(labels).toHaveCount(7)
    const top = await page
      .locator('thead')
      .evaluate((el) => el.getBoundingClientRect().top + scrollY)
    for (const y of [top + 120, top + 390]) {
      await page.evaluate((offset) => scrollTo({ top: offset, behavior: 'instant' }), y)
      const aligned = await labels.evaluateAll((headers) => {
        const cells = document.querySelector('tbody tr')!.children
        return headers.every((header, i) => {
          const rect = header.getBoundingClientRect()
          return (
            Math.abs(rect.top) <= 1 &&
            Math.abs(rect.left - cells[i].getBoundingClientRect().left) <= 1 &&
            document.elementFromPoint(rect.left + 6, rect.top + 6) === header
          )
        })
      })
      expect(aligned, 'pinned and unobscured at ' + width).toBe(true)
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    await expect
      .poll(() => labels.first().evaluate((el) => el.getBoundingClientRect().top))
      .toBeGreaterThan(100)
  }
})

test('mobile text enlargement keeps the next stage readable as one word', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addStyleTag({ content: ':root {font-size: 150% !important}' })
  await page.evaluate(() => document.fonts.ready)
  const next = page.getByText('Предложение', { exact: true })
  await expect(next).toBeVisible()
  const lineCount = await next.evaluate(
    (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
  )
  expect(lineCount).toBeLessThan(1.1)
})

test('wordmark is an unselectable vector with outlined lettering', async ({ page }) => {
  const brand = page.locator('header img')
  await expect(brand).toHaveAttribute('alt', 'PlazmaOnline')
  // currentSrc can be empty before the browser has decoded a remote SVG.
  const url = await brand.evaluate(async (el: HTMLImageElement) => {
    await el.decode()
    return el.currentSrc
  })
  expect(url).toMatch(/\/logo\.svg(?:\?|$)/)
  const requests = await page.evaluate(
    (src) =>
      performance
        .getEntriesByName(src, 'resource')
        .map((e) => (e as PerformanceResourceTiming).initiatorType),
    url,
  )
  expect(requests).toEqual(['link'])
  const response = await page.request.get(url)
  expect(response.headers()['content-type']).toContain('image/svg+xml')
  const markup = await response.text()
  expect(markup).not.toMatch(/<(text|image|foreignObject)\b|Plazma-Online/i)
  expect(markup.match(/<path/g)?.length).toBeGreaterThan(10)
  await expect(brand).toHaveCSS('user-select', 'none')
  await expect(page.locator('header')).not.toContainText(/Plazma/i)
})

test('search recovers matches outside the current filter and restores keyboard focus', async ({
  page,
}) => {
  const input = page.getByRole('searchbox')
  await page.getByRole('button', { name: /Ожидают подбора/ }).click()
  await expect(page.getByText(/Позиция не входит в итог/).filter({ visible: true })).toBeVisible()
  await input.fill('DN 110x3.2')
  await page.getByRole('button', { name: /Показать во всей заявке/ }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('DN 110x3.2')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await input.fill('не найдено')
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
})

for (const width of [1280, 390]) {
  test(
    'shipping totals filter the order without changing the invoice at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 840 })
      const toggle = page.getByRole('button', { name: 'Сроки отгрузки' })
      await toggle.click()
      const summary = page.getByRole('group', { name: /Отгрузка после оплаты/ })
      await expect(summary).toContainText(/65\s844/)
      await expect(summary).toContainText(/65\s942/)
      await summary.getByRole('button', { name: /5–7 рабочих дней/ }).click()
      const rows = width > 960 ? page.locator('tbody tr') : page.getByRole('article')
      await expect(rows).toHaveCount(2)
      await expect(rows.last()).toContainText('DEMO-009')
      await expect(page.getByRole('region', { name: /Стоимость/ })).toContainText(/131\s786/)
      await page.getByRole('button', { name: 'Сбросить срок отгрузки' }).click()
      await expect(rows).toHaveCount(10)
      await expect(toggle).toBeFocused()
    },
  )

  test('jumps to the pending row and explains the new price at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 770 })
    if (width <= 740) await page.getByRole('button', { name: 'Поиск по товарам' }).click()
    await page.getByRole('searchbox').fill('клапан')
    const target = width > 960 ? page.locator('tbody tr').last() : page.getByRole('article').last()
    await page.getByRole('button', { name: /Осталось подобрать тройник/ }).click()
    await expect(target).toBeFocused()
    await expect(target).toBeInViewport({ ratio: 0.8 })
    await expect(target).toContainText('Ожидает подбора')
    await page.getByRole('link', { name: 'К началу заявки' }).click()
    await expect(page.getByRole('heading', { name: /Заявка №/ })).toBeInViewport()
    await page.getByRole('button', { name: 'Все этапы обработки' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Предложение' }).click()
    const overview = page.getByRole('region', { name: 'Обработка заявки' })
    await expect(overview).toContainText(/4\sшт\.\s×\s1\s400\s₽/)
    await expect(overview).toContainText(/\+5\s600\s₽/)
    await expect(page.getByText('Оплата пока не требуется')).toHaveCount(0)
    await expect(page.getByText('Не оплачено')).toHaveCount(0)
    await page.getByRole('button', { name: /Добавили тройник/ }).click()
    await expect(target).toBeFocused()
    await expect(target).toBeInViewport({ ratio: 0.8 })
    await expect(target).toContainText('DEMO-010')
  })
}

test('reflows the order and shipping summary when text doubles', async ({ page }) => {
  await page.addStyleTag({ content: ':root {font-size:200% !important}' })
  await page.getByRole('button', { name: 'Сроки отгрузки' }).click()
  for (const width of [320, 390, 768, 961, 1200, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page
      .locator('body,header,main,main section,main div,button,th,td,article,h1,h2,h3,p,footer')
      .evaluateAll((els) =>
        els
          .filter((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.tagName, el.className]),
      )
    expect(overflow, 'zoom at ' + width).toEqual([])
  }
})

test('filtered subtotal stays distinguishable from the overall estimate', async ({ page }) => {
  await page.getByRole('button', { name: 'Сроки отгрузки' }).click()
  await page.getByRole('button', { name: /5–7 рабочих дней/ }).click()
  const list = page.getByRole('region', { name: 'Состав заявки' })
  await expect(list).toContainText(/По фильтру\s+65\s942\s₽/)
  await expect(list).toContainText(/Предварительный итог по заявке\s*131\s786\s₽/)
})

test('invoice scope and grouped shipping remain accessible when switching scenarios', async ({
  page,
}) => {
  const audit = async () => {
    // Measure the readable state, after any dialog or panel has finished fading.
    await page.evaluate(async () => {
      const transitions = document.getAnimations().filter((a) => a instanceof CSSTransition)
      await Promise.allSettled(transitions.map((a) => a.finished))
    })
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      result.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
    ).toEqual([])
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Сроки отгрузки' }).click()
  await audit()
  await page.getByRole('button', { name: /Срок уточняется/ }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('article')).not.toContainText('₽')
  await page.getByRole('button', { name: 'Все этапы обработки' }).click()
  await audit()
  await page.getByRole('dialog').getByRole('button', { name: 'Предложение' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await audit()
  await page.getByRole('button', { name: 'Все этапы обработки' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Подбор 9/10' }).click()
  await expect(page.getByRole('region', { name: 'Стоимость и оплата' })).toContainText(
    /Счёт на 9 позиций/,
  )
})

test('aligns the progress labels with the invoice and keeps more products in view', async ({
  page,
}) => {
  for (const width of [961, 1024, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 768 })
    await page.evaluate(() => document.fonts.ready)
    const steps = page.getByRole('region', { name: 'Обработка заявки' })
    const invoice = page.getByRole('region', { name: 'Стоимость и оплата' })
    const label = await steps.getByText('Отгрузка', { exact: true }).boundingBox()
    const download = await invoice.getByRole('button', { name: /Скачать счёт/ }).boundingBox()
    const gap = label!.y + label!.height - (download!.y + download!.height)
    expect(Math.abs(gap), 'bottom edges at ' + width).toBeLessThanOrEqual(1)
    if (width === 1366)
      await expect(page.locator('tbody tr').nth(1)).toBeInViewport({ ratio: 0.99 })
    await expect(page.getByRole('banner').getByText('Реквизиты', { exact: true })).toBeVisible()
  }
  await page.setViewportSize({ width: 375, height: 667 })
  await expect(page.getByRole('article').first()).toBeInViewport()
})

test('shipping options and tab counts follow the search term', async ({ page }) => {
  const search = page.getByRole('searchbox')
  await search.fill('тройник')
  const show = page.getByRole('button', { name: 'Сроки отгрузки' })
  await show.click()
  const groups = page.getByRole('group', { name: 'Отгрузка после оплаты' })
  await expect(groups.getByRole('button')).toHaveCount(2)
  await expect(groups).not.toContainText('5–7')
  await expect(groups).toContainText(/5\s880/)
  await expect(page.getByRole('button', { name: /^Все 2$/ })).toBeVisible()
  await groups.getByRole('button', { name: /2–3/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(search).toHaveValue('тройник')
  await page.getByRole('button', { name: 'Сбросить срок отгрузки' }).click()
  await page.getByRole('button', { name: /Ожидают подбора/ }).click()
  await show.click()
  await expect(groups.getByRole('button')).toHaveCount(1)
  await expect(groups).toContainText('Срок уточняется')
  await search.fill('abc-unavailable')
  await expect(groups).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Ничего не нашли' })).toBeVisible()
})

test('demonstrates paid assembly and completed shipment without the earlier invoice', async ({
  page,
}) => {
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 740 })
    for (const name of ['Сборка', 'Отгрузка']) {
      await page.getByRole('button', { name: 'Все этапы обработки' }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByRole('listitem')).toHaveCount(6)
      await dialog.getByRole('button', { name: new RegExp('^' + name) }).click()
      const progress = page.getByRole('region', { name: 'Обработка заявки' })
      await expect(progress.locator('[aria-current=step]')).toContainText(name)
      const finances = page.getByRole('region', { name: 'Стоимость и оплата' })
      await expect(finances).toContainText(/137\s386/)
      await expect(finances.getByText('Оплачено', { exact: true })).toBeVisible()
      await expect(finances).not.toContainText(/Счёт готовится|Оплата пока|Скачать счёт/)
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '10')
      await finances.getByRole('button', { name: /Показать товары/ }).click()
      await expect(page.getByRole('heading', { name: 'Состав заявки' })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
  }
})

test('search preserves an active shipping constraint until explicitly cleared', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Сроки отгрузки' }).click()
  await page.getByRole('button', { name: /5–7 рабочих дней/ }).click()
  await page.getByRole('searchbox').fill('Труба')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody tr')).toContainText('DEMO-008')
  await page.getByRole('button', { name: 'Очистить поиск' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(2)
})

test('compact mobile search opens from the toolbar and returns focus when closed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  const open = page.getByRole('button', { name: 'Поиск по товарам' })
  await expect(open).toBeVisible()
  await open.click()
  const field = page.getByRole('searchbox')
  await expect(field).toBeFocused()
  await field.fill('Sinikon')
  await expect(page.getByRole('article')).toHaveCount(1)
  await field.press('Escape')
  await expect(open).toBeFocused()
  await expect(field).toBeHidden()
  await expect(page.getByRole('article')).toHaveCount(10)
})
