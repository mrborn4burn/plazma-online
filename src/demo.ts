import source from './data/order.json'
import type { OrderState, Position } from './order'

export const scenarios = {
  received: {
    label: 'Получена',
    help: 'Проверяем список товаров и реквизиты плательщика.',
    tip: 'Чтобы увидеть первые цены и сроки, нажмите',
    heading: 'Заявка получена',
    note: 'Скоро начнём подбирать товары.',
  },
  selecting: {
    label: 'Подбор 7/10',
    help: 'Семь позиций оценены. По остальным уточняем цены и сроки.',
    tip: 'Чтобы увидеть ещё два товара и счёт на девять позиций, нажмите',
    heading: 'Подбираем товары',
    note: 'Уточняем цены и сроки для трёх позиций.',
  },
  partial: {
    label: 'Подбор 9/10',
    help: 'Готов счёт на девять позиций. Тройник пока не входит в сумму.',
    tip: 'Счёт можно скачать сейчас. Чтобы увидеть цену тройника, нажмите',
    heading: 'Подбираем товары',
    note: '',
  },
  ready: {
    label: 'Предложение',
    help: 'Подобраны все десять позиций. Сверьте цены и сроки до согласования.',
    tip: 'Чтобы увидеть заказ после согласования и оплаты, нажмите',
    heading: 'Предложение готово',
    note: 'Проверьте цены и сроки отгрузки.',
  },
  packing: {
    label: 'Сборка',
    help: 'Оплата получена. Комплектуем заказ для отправки.',
    tip: 'Чтобы проверить, какие товары уже отправлены, нажмите',
    heading: 'Собираем заказ',
    note: 'После сборки передадим товары на отгрузку. От вас пока ничего не требуется.',
  },
  shipped: {
    label: 'Отгрузка',
    help: 'Передали товары в доставку. При получении сверьте их с заявкой.',
    tip: 'Товары отгружены. Завершите тур, чтобы вернуться к исходному этапу.',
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
  if ((key === 'ready' || key === 'packing' || key === 'shipped') && item.id === pending?.id) {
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
  const { heading, note } = scenarios[key]
  const items = lines.map((item, index) => forScenario(item, index, key))
  const paid = key === 'packing' || key === 'shipped'
  const originalPayment = source.paymentStatus === 'paid' ? 'paid' : 'unpaid'
  return {
    number: source.number,
    payer: source.payer,
    heading,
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
