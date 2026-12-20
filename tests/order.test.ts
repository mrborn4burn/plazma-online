import { expect, it } from 'vitest'
import { parse } from 'csv-parse/sync'
import { readFileSync } from 'node:fs'
import order from '../src/data/order.json'
import { getScenario } from '../src/demo'
import { summarize, filterItems, money, shippingGroups } from '../src/order'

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

it('recognizes copied dimensions, different multiplication signs, spaces and SKU punctuation', () => {
  const items = getScenario('partial').items
  for (const query of ['DN 110x3.2', 'dn110 х 3,2', 'DN110×3,2', 'DEMO 001', 'DEMO‑001']) {
    expect(
      filterItems(items, 'all', query).map((item) => item.id),
      query,
    ).toEqual([1])
  }
  expect(filterItems(items, 'all', '3000\u00a0мм').map((item) => item.id)).toEqual([1, 8])
  expect(filterItems(items, 'all', 'DN 110')).toHaveLength(8)
  expect(filterItems(items, 'all', 'тройник dn 160 / 110')).toHaveLength(1)
  expect(filterItems(items, 'all', 'DN110×3,3')).toHaveLength(0)
})

it('does not request payment while the invoice for a changed order is pending', () => {
  expect(getScenario('ready').payment).toBeNull()
  expect(getScenario('partial').payment).toBe('unpaid')
})

it('summarizes shipping times independently of filters and excludes the unpriced row', () => {
  const items = getScenario('partial').items
  expect(shippingGroups(items)).toEqual([
    { eta: '2-3 рабочих дня после оплаты', size: 7, total: 6584400 },
    { eta: '5-7 рабочих дней после оплаты', size: 2, total: 6594200 },
    { eta: null, size: 1, total: null },
  ])
  expect(shippingGroups(getScenario('received').items)).toEqual([
    { eta: null, size: 10, total: null },
  ])
  expect(shippingGroups([])).toEqual([])
  expect(filterItems(items, { eta: null }, '')).toEqual(items.slice(9))
  expect(filterItems(items, { eta: items[7].shippingEta }, 'клапан')).toEqual(items.slice(8, 9))
})

it('only marks the two later stages as paid and never reuses a PDF for a different sum', () => {
  for (const stage of ['packing', 'shipped'] as const) {
    const demo = getScenario(stage)
    expect(demo.payment).toBe('paid')
    expect(demo.invoice).toBeNull()
    expect(demo.highlight).toBeUndefined()
    expect(summarize(demo.items)).toEqual({ count: 10, size: 10, total: 13738600 })
    expect(demo.items).toEqual(getScenario('ready').items)
  }
  expect(getScenario('partial').items).toEqual(order.items)
})
