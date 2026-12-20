import source from './data/order.json'
import type { OrderState, Position } from './order'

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
    detail: 'Исходная заявка со счётом',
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
  packing: {
    name: 'Сборка',
    detail: 'Заказ оплачен, товары комплектуются',
    step: 3,
    heading: 'Собираем заказ',
    note: 'После сборки передадим товары на отгрузку. От вас пока ничего не требуется.',
  },
  shipped: {
    name: 'Отгружено',
    detail: 'Все товары переданы в доставку',
    step: 4,
    heading: 'Заказ отгружен',
    note: 'Передали все товары в доставку. При получении сверьте их с составом заявки.',
  },
} as const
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

// The supplied quote has one unresolved line. Its offer only exists in later demo states.
const lines = source.items.map((item): Position => {
  const { status } = item
  if (status !== 'matched' && status !== 'pending') throw new Error('Неизвестный статус позиции')
  return { ...item, status }
})
const pending = lines.find((item) => item.status === 'pending')

function forScenario(item: Position, index: number, key: Scenario): Position {
  if (key === 'received' || (key === 'selecting' && index >= 7)) return noOffer(item)
  if (scenarios[key].step >= 2 && item.id === pending?.id) {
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

export function getScenario(key: Scenario): OrderState {
  const { heading, step, note } = scenarios[key]
  const items = lines.map((item, index) => forScenario(item, index, key))
  const paid = key === 'packing' || key === 'shipped'
  const originalPayment = source.paymentStatus === 'paid' ? 'paid' : 'unpaid'
  return {
    number: source.number,
    payer: source.payer,
    heading,
    step,
    note,
    items,
    shipped: key === 'shipped',
    highlight:
      key === 'partial' || key === 'ready'
        ? items.find((item) => item.id === pending?.id)
        : undefined,
    invoice: key === 'partial' ? source.invoice : null,
    payment: paid ? 'paid' : key === 'partial' ? originalPayment : null,
  }
}
