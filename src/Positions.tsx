import { useState } from 'react'
import { Clock3, Search, SearchX, X } from 'lucide-react'
import { filterItems, lineCost, money, summarize, type Filter, type Position } from './order'
import s from './Positions.module.css'

function nameWithUnits(name: string) {
  return name.replace(/(\d) (мм|м)(?= |$)/gu, '$1\u00a0$2')
}

function Offer({ item }: { item: Position }) {
  return item.supplierName ? (
    <>
      <span className={s.product}>{nameWithUnits(item.supplierName)}</span>
      <span className={s.sku}>{item.supplierSku}</span>
    </>
  ) : (
    <span className={s.wait}>
      <Clock3 size={15} />
      Ожидает подбора
    </span>
  )
}
function Shipping({ eta }: { eta: string | null }) {
  if (!eta) return <span className={s.missing}>Уточняется</span>
  return (
    <>
      {eta.replace(' после оплаты', '').replace('-', '–')}
      <small>после оплаты</small>
    </>
  )
}

function Lines({ items }: { items: Position[] }) {
  return (
    <>
      <table>
        <caption className="visuallyHidden">Сопоставление заявки и предложения поставщика</caption>
        <thead>
          <tr>
            {[
              '№',
              'Вы запросили',
              'Мы предлагаем',
              'Кол-во',
              'Цена за ед.',
              'Сумма',
              'Отгрузка',
            ].map((title) => (
              <th scope="col" key={title}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const cost = lineCost(item)
            return (
              <tr key={item.id}>
                <td>{item.id}</td>
                <th scope="row">{nameWithUnits(item.clientName)}</th>
                <td>
                  <Offer item={item} />
                </td>
                <td>
                  {item.quantity} {item.unit}
                </td>
                <td>{item.unitPriceKopecks === null ? '—' : money(item.unitPriceKopecks)}</td>
                <td>{cost === null ? '—' : money(cost)}</td>
                <td>
                  <Shipping eta={item.shippingEta} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className={s.cards}>
        {items.map((item) => {
          const cost = lineCost(item)
          return (
            <article key={item.id}>
              <div className={s.request}>
                <span>№ {item.id} · Вы запросили</span>
                <span>
                  {item.quantity} {item.unit}
                </span>
              </div>
              <h3>{nameWithUnits(item.clientName)}</h3>
              {item.supplierName && <p>Мы предлагаем</p>}
              <Offer item={item} />
              {cost !== null && item.unitPriceKopecks !== null ? (
                <div className={s.cost}>
                  <span>
                    {item.quantity} {item.unit} × {money(item.unitPriceKopecks)}
                  </span>
                  <strong>{money(cost)}</strong>
                </div>
              ) : (
                <p className={s.pending}>Цена пока неизвестна. В итог не включено.</p>
              )}
              <div className={s.delivery}>
                Отгрузка{' '}
                <span>
                  <Shipping eta={item.shippingEta} />
                </span>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

export function Positions({ items }: { items: Position[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const { size, count, total } = summarize(items)
  const filtered = filterItems(items, filter, query)
  const filters = [
    ['all', 'Все', size],
    ['matched', 'Подобраны', count],
    ['pending', 'Ожидают подбора', size - count],
  ] as const
  return (
    <section aria-labelledby="items-heading" className={'surface ' + s.list}>
      <div className={s.toolbar}>
        <h2 id="items-heading">Состав заявки</h2>
        <div className={s.search}>
          <Search size={17} />
          <input
            type="search"
            placeholder="Поиск по названию или артикулу"
            aria-label="Поиск по названию или артикулу"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              className="icon"
              aria-label="Очистить поиск"
              onClick={(e) => {
                setQuery('')
                e.currentTarget.parentElement?.querySelector('input')?.focus()
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <div className={s.filters} role="group" aria-label="Отбор позиций">
          {filters.map(([key, label, value]) => (
            <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {label} <span>{value}</span>
            </button>
          ))}
        </div>
      </div>
      <span className="visuallyHidden" role="status">
        Показано позиций {filtered.length} из {size}
      </span>
      {filtered.length > 0 ? (
        <Lines items={filtered} />
      ) : (
        <div className={s.noItems}>
          <SearchX size={30} />
          <h3>
            {!size
              ? 'В заявке пока нет товаров'
              : query.trim()
                ? 'Ничего не нашли'
                : filter === 'pending'
                  ? 'Все товары подобраны'
                  : 'Подобранных товаров пока нет'}
          </h3>
          {size > 0 && (
            <button
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
            >
              Сбросить фильтры
            </button>
          )}
        </div>
      )}
      {total !== null && (
        <div className={s.total}>
          <span>{count < size ? 'Предварительный итог по заявке' : 'Итого по заявке'}</span>
          <strong>{money(total)}</strong>
        </div>
      )}
    </section>
  )
}
