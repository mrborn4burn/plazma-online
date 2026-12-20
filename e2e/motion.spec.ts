import { expect, test, type Page } from '@playwright/test'

async function trackMotion(page: Page, reducedMotion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion })
  await page.goto('./')
  await page.getByRole('heading', { name: /Заявка №/ }).waitFor()
  await page.evaluate(() => {
    document.addEventListener('transitionend', (event) => {
      const node = event.target as HTMLElement
      if (event.propertyName === 'opacity' && node.matches('dialog') && !event.pseudoElement) {
        document.body.dataset.dialogFades = String(
          Number(document.body.dataset.dialogFades ?? 0) + 1,
        )
      }
      if (event.propertyName === 'grid-template-rows') {
        document.body.dataset.folds = String(Number(document.body.dataset.folds ?? 0) + 1)
      }
      if (event.propertyName === 'transform' && node.closest('[role="progressbar"]')) {
        document.body.dataset.progress = 'changed'
      }
      if (
        event.propertyName === 'transform' &&
        node.matches('section[aria-label="Обучающий тур"]')
      ) {
        document.body.dataset.tip = node.innerText
      }
    })
    const positions = new Set<number>()
    window.addEventListener('scroll', () => {
      positions.add(window.scrollY)
      document.body.dataset.positions = String(positions.size)
    })
  })
}

test('modals fade in and out and release keyboard focus after dismissal', async ({ page }) => {
  await trackMotion(page, 'no-preference')
  const open = page.getByRole('button', { name: /Реквизиты/ })
  const modal = page.getByRole('dialog')
  await open.click()
  await expect(page.locator('body')).toHaveAttribute('data-dialog-fades', '1')
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
  await expect(page.locator('body')).toHaveAttribute('data-dialog-fades', '2')
  await expect(open).toBeFocused()
  await open.click()
  await modal.getByRole('button', { name: 'Закрыть' }).click()
  await expect(modal).toBeHidden()
  await open.click()
  await page.mouse.click(10, 10)
  await expect(modal).toBeHidden()
})

test('the hint enters beside each next step and the progress bar updates', async ({ page }) => {
  await trackMotion(page, 'no-preference')
  const body = page.locator('body')
  await page.getByRole('button', { name: 'Обучающий тур' }).click()
  await expect(body).toHaveAttribute('data-tip', /Шаг 1 из 6/)
  await expect(body).toHaveAttribute('data-progress', 'changed')
  await page.getByRole('button', { name: 'Подбор 7/10' }).click()
  await expect(body).toHaveAttribute('data-tip', /Шаг 2 из 6/)
  await expect(page.getByRole('button', { name: 'Подбор 9/10' })).toBeFocused()
})

test('mobile controls fold both ways and a long anchor scroll passes through intermediate positions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await trackMotion(page, 'no-preference')
  const body = page.locator('body')
  const trigger = page.getByRole('button', { name: 'Сроки отгрузки' })
  const group = page.getByRole('group', { name: 'Отгрузка после оплаты' })
  await trigger.click()
  await expect(body).toHaveAttribute('data-folds', '1')
  await group.getByRole('button').first().press('Escape')
  await expect(group).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(body).toHaveAttribute('data-folds', '2')
  await page.getByRole('button', { name: 'Поиск по товарам' }).click()
  const input = page.getByRole('searchbox')
  await expect(input).toBeFocused()
  await expect(body).toHaveAttribute('data-folds', '3')
  await input.press('Escape')
  await expect(body).toHaveAttribute('data-folds', '4')
  await trigger.click()
  await page.getByRole('button', { name: /Осталось подобрать/ }).click()
  const row = page.getByRole('article').last()
  await expect(row).toBeFocused()
  await expect(row).toBeInViewport({ ratio: 0.9 })
  expect(Number(await body.getAttribute('data-positions'))).toBeGreaterThan(2)
  await page.getByRole('link', { name: 'К началу заявки' }).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
})

test('reduced motion keeps overlays and anchors instant', async ({ page }) => {
  await trackMotion(page, 'reduce')
  await page.getByRole('button', { name: 'Все этапы обработки' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const schedule = page.getByRole('button', { name: 'Сроки отгрузки' })
  await schedule.click()
  await schedule.click()
  await page.getByRole('button', { name: /Осталось подобрать/ }).click()
  await expect(page.locator('tbody tr').last()).toBeInViewport()
  await expect(page.locator('body')).not.toHaveAttribute('data-dialog-fades', /.+/)
  await expect(page.locator('body')).not.toHaveAttribute('data-folds', /.+/)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe(
    'auto',
  )
})
