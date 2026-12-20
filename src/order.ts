export type Position = {
  id: number
  clientName: string
  supplierName: string | null
  supplierSku: string | null
  quantity: number
  unit: string
  unitPriceKopecks: number | null
  lineTotalKopecks: number | null
  shippingEta: string | null
  status: 'matched' | 'pending'
}

export type OrderState = {
  number: string
  payer: { name: string; inn: string; kpp: string; address: string; email: string }
  items: Position[]
  heading: string
  note: string
  step: number
  shipped: boolean
  highlight?: Position
  invoice: { number: string; filename: string; url: string } | null
  payment: 'paid' | 'unpaid' | null
}

export type StatusFilter = 'all' | Position['status']
export type ShippingFilter = { eta: string | null }
type Filter = StatusFilter | ShippingFilter
export const steps = [
  { label: 'Получена', help: 'Проверяем список товаров и реквизиты плательщика.' },
  {
    label: 'Подбор товаров',
    help: 'Ищем товары у поставщиков. Счёт на часть позиций может появиться до завершения подбора.',
  },
  {
    label: 'Предложение',
    help: 'Когда все позиции подобраны, проверьте товары, количество, цены и сроки.',
  },
  { label: 'Сборка', help: 'После согласования и оплаты комплектуем товары к отправке.' },
  {
    label: 'Отгрузка',
    help: 'Передаём товары в отгрузку. Срок для каждой позиции отсчитывается от оплаты.',
  },
]
export function lineCost(item: Position) {
  return item.status === 'matched' && item.unitPriceKopecks !== null
    ? item.quantity * item.unitPriceKopecks
    : null
}

export function summarize(items: Position[]) {
  const priced = items.map(lineCost).filter((value) => value !== null)
  return {
    size: items.length,
    count: priced.length,
    total: priced.length ? priced.reduce((sum, value) => sum + value, 0) : null,
  }
}

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
export const money = (kopecks: number) => rubles.format(kopecks / 100)

export function shippingGroups(items: Position[]) {
  const groups = new Map<string | null, Position[]>()
  for (const item of items) {
    const group = groups.get(item.shippingEta)
    if (group) group.push(item)
    else groups.set(item.shippingEta, [item])
  }
  return Array.from(groups, ([eta, rows]) => {
    const { size, total } = summarize(rows)
    return { eta, size, total }
  })
}

function searchKey(text: string) {
  return text
    .toLowerCase()
    .replace(/[\s\u2010-\u2014-]+/gu, '')
    .replace(/(\d)[xх×](?=\d)/gu, '$1×')
    .replace(/(\d)\.(?=\d)/gu, '$1,')
}

export function filterItems(items: Position[], filter: Filter, query: string) {
  const search = searchKey(query)
  return items.filter(
    (item) =>
      (typeof filter === 'object'
        ? item.shippingEta === filter.eta
        : filter === 'all' || filter === item.status) &&
      (!search ||
        [item.clientName, item.supplierName, item.supplierSku].some(
          (field) => field && searchKey(field).includes(search),
        )),
  )
}
