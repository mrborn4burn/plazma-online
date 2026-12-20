import source from './data/order.json'

export type Position = (typeof source.items)[number]
export type Filter = 'all' | 'matched' | 'pending' | { eta: string | null }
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
export const scenarios = {
  received: {
    name: 'Получена',
    detail: 'Проверяем список товаров',
    step: 0,
    heading: 'Заявка получена',
    note: 'Скоро начнём подбирать товары. От вас пока ничего не требуется.',
  },
  selecting: {
    name: 'Подбор · 7 из 10',
    detail: 'Первые цены известны, счёт ещё готовится',
    step: 1,
    heading: 'Подбираем товары',
    note: 'Уточняем цены и сроки для трёх позиций. Пока ничего делать не нужно.',
  },
  partial: {
    name: 'Подбор · 9 из 10',
    detail: 'Исходная заявка с учебным счётом',
    step: 1,
    heading: 'Подбираем товары',
    note: 'От вас пока ничего не требуется.',
  },
  ready: {
    name: 'Предложение · 10 из 10',
    detail: 'Пример с условной ценой десятой позиции',
    step: 2,
    heading: 'Предложение готово',
    note: 'Проверьте цены и сроки отгрузки.',
  },
}
export type Scenario = keyof typeof scenarios
export const choices = Object.keys(scenarios) as Scenario[]

function noOffer(item: Position): Position {
  return {
    ...item,
    supplierName: null,
    supplierSku: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
    shippingEta: null,
    status: 'pending',
  }
}

function forScenario(item: Position, key: Scenario): Position {
  if (key === 'received' || (key === 'selecting' && item.id > 7)) return noOffer(item)
  if (key === 'ready' && item.id === 10) {
    const price = 140000
    return {
      ...item,
      status: 'matched',
      supplierSku: 'DEMO-010',
      supplierName: 'Тройник ПВХ переходной DN160/110, 45°',
      unitPriceKopecks: price,
      lineTotalKopecks: price * item.quantity,
      shippingEta: '5-7 рабочих дней после оплаты',
    }
  }
  return item
}

export function getScenario(key: Scenario) {
  const items = source.items.map((item) => forScenario(item, key))
  return {
    ...scenarios[key],
    items,
    highlight:
      key === 'partial' || key === 'ready' ? items.find((item) => item.id === 10) : undefined,
    invoice: key === 'partial' ? source.invoice : null,
    payment: key === 'partial' ? source.paymentStatus : null,
  }
}
export type OrderState = ReturnType<typeof getScenario>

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
  currency: source.currency,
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
      [item.clientName, item.supplierName, item.supplierSku].some(
        (field) => field && searchKey(field).includes(search),
      ),
  )
}
