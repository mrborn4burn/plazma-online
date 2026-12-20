import { expect, it } from 'vitest'
import { parse } from 'csv-parse/sync'
import { readFileSync } from 'node:fs'
import order from '../src/data/order.json'
import { getScenario, summarize, filterItems, money } from '../src/order'

it('keeps the original ten positions consistent with the independent CSV', () => {
  const rows = parse<Record<string, string>>(readFileSync('tests/positions.csv'), {
    columns: true,
    bom: true,
  })
  expect(rows).toHaveLength(10)
  order.items.forEach((item, index) => {
    for (const [key, value] of Object.entries(item)) {
      expect(rows[index][key]).toBe(String(value ?? ''))
    }
    if (item.unitPriceKopecks !== null)
      expect(item.lineTotalKopecks).toBe(item.quantity * item.unitPriceKopecks)
  })
})
it.each([
  ['received', 0, null, false],
  ['selecting', 7, 6584400, false],
  ['partial', 9, 13178600, true],
  ['ready', 10, 13738600, false],
] as const)(
  'calculates the whole %s order independently of invoice availability',
  (key, count, total, invoice) => {
    const state = getScenario(key)
    expect(summarize(state.items)).toEqual({ count, total, size: 10 })
    expect(state.invoice !== null).toBe(invoice)
  },
)
it('does not leak simulated items into the real quote or charge for a missing price', () => {
  getScenario('ready')
  const state = getScenario('partial')
  expect(state.items).toEqual(order.items)
  expect(state.items[9]).toMatchObject({
    status: 'pending',
    quantity: 4,
    unitPriceKopecks: null,
    supplierName: null,
  })
  expect(summarize(state.items.slice(9)).total).toBeNull()
  expect(summarize([])).toEqual({ count: 0, size: 0, total: null })
  expect(state.invoice?.number).toBe('DEMO-853933')
})
it('uses quantity times price, including a genuine zero, without rounding kopecks away', () => {
  const part = getScenario('partial').items[0]
  if (part.unitPriceKopecks === null) throw new Error('Expected priced fixture')
  expect(summarize([{ ...part, unitPriceKopecks: 0 }]).total).toBe(0)
  expect(summarize([{ ...part, unitPriceKopecks: 13 }]).total).toBe(104)
  expect(money(104).replace(/\s/g, ' ')).toBe('1,04 ₽')
  expect(money(13178600).replace(/\s/g, ' ')).toBe('131 786 ₽')
})
it('searches both names and supplier codes, respects the chosen filter', () => {
  const items = getScenario('partial').items
  expect(filterItems(items, 'pending', '')[0].id).toBe(10)
  expect(filterItems(items, 'matched', '  sinikon ')).toHaveLength(1)
  expect(filterItems(items, 'all', 'demo-009')[0].id).toBe(9)
  expect(filterItems(items, 'pending', 'DN160/110')).toHaveLength(1)
  expect(filterItems(items, 'matched', 'DN160/110')).toHaveLength(0)
})
