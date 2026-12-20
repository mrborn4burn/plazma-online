import { useState, useRef, useImperativeHandle, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, ChevronRight, Clock3, Search, SearchX, Truck, X } from 'lucide-react'
import {
  filterItems,
  lineCost,
  money,
  shippingGroups,
  summarize,
  type Filter,
  type Position,
} from './order'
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
function shortEta(eta: string) {
  return eta.replace(' после оплаты', '').replace('-', '–')
}

function Shipping({ eta }: { eta: string | null }) {
  if (!eta) return <span className={s.missing}>Уточняется</span>
  return (
    <>
      {shortEta(eta)}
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
              <tr key={item.id} data-position={item.id} tabIndex={-1}>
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
            <article key={item.id} data-position={item.id} tabIndex={-1}>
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
                <p className={s.pending}>Цена пока неизвестна. Позиция не входит в итог.</p>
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

function positionCount(n: number) {
  return n + (n === 1 ? ' позиция' : n >= 2 && n <= 4 ? ' позиции' : ' позиций')
}

function ShippingSummary({
  items,
  select,
}: {
  items: Position[]
  select: (filter: Filter) => void
}) {
  return (
    <div role="group" aria-label="Отгрузка после оплаты" className={s.schedule}>
      <p>Отгрузка после оплаты</p>
      {shippingGroups(items).map(({ eta, size, total }) => (
        <button key={eta ?? 'unknown'} onClick={() => select({ eta })}>
          <span>{eta ? shortEta(eta) : 'Срок уточняется'}</span>
          <span>{positionCount(size)}</span>
          <strong>{total === null ? 'Без цены' : money(total)}</strong>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  )
}

export type PositionList = { reveal(id: number): void }

export function Positions({ items, ref }: { items: Position[]; ref: Ref<PositionList> }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const list = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const { size, count, total } = summarize(items)
  const filtered = filterItems(items, filter, query)
  const subtotal = summarize(filtered).total
  const etaFilter = typeof filter === 'object'
  const otherMatches =
    query.trim() && !filtered.length && filter !== 'all'
      ? filterItems(items, 'all', query).length
      : 0
  const filters = [
    ['all', 'Все', size],
    ['matched', 'Подобраны', count],
    ['pending', 'Ожидают подбора', size - count],
  ] as const

  function choose(next: Filter) {
    setFilter(next)
    setScheduleOpen(false)
  }

  useImperativeHandle(ref, () => ({
    reveal(id) {
      // Restore filtered-out rows before choosing the visible table or card.
      flushSync(() => {
        choose('all')
        setQuery('')
      })
      const matches = list.current?.querySelectorAll<HTMLElement>('[data-position="' + id + '"]')
      const row = Array.from(matches ?? []).find((node) => node.getClientRects().length)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center' })
    },
  }))

  function selectShipping(next: Filter) {
    choose(next)
    toggle.current?.focus({ preventScroll: true })
  }

  function reset(keepQuery = false) {
    choose('all')
    if (!keepQuery) setQuery('')
    input.current?.focus()
  }

  return (
    <section ref={list} aria-labelledby="items-heading" className={'surface ' + s.list}>
      <div className={s.toolbar}>
        <h2 id="items-heading">Состав заявки</h2>
        {count > 0 && (
          <button
            ref={toggle}
            className={s.shippingToggle}
            aria-label="Сроки отгрузки"
            aria-expanded={scheduleOpen}
            onClick={() => setScheduleOpen(!scheduleOpen)}
          >
            <Truck size={17} />
            <span>
              Сроки<span className={s.long}> отгрузки</span>
            </span>
            <ChevronDown size={15} />
          </button>
        )}
        <div className={s.search}>
          <Search size={17} />
          <input
            ref={input}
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
              onClick={() => {
                setQuery('')
                input.current?.focus()
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
        {scheduleOpen && <ShippingSummary items={items} select={selectShipping} />}
        <div className={s.filters} role="group" aria-label="Отбор позиций">
          {filters.map(([key, label, value]) => (
            <button key={key} aria-pressed={key === filter} onClick={() => choose(key)}>
              {label} <span>{value}</span>
            </button>
          ))}
        </div>
      </div>
      {etaFilter && (
        <div className={s.selection}>
          <Truck size={17} />
          <span>
            {filter.eta
              ? 'Отгрузка через ' + filter.eta.replace('-', '–')
              : 'Срок отгрузки уточняется'}
          </span>
          <button
            className="icon"
            aria-label="Сбросить срок отгрузки"
            onClick={() => selectShipping('all')}
          >
            <X />
          </button>
        </div>
      )}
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
              : otherMatches
                ? 'В этом списке совпадений нет'
                : query.trim()
                  ? 'Ничего не нашли'
                  : filter === 'pending'
                    ? 'Все товары подобраны'
                    : 'Подобранных товаров пока нет'}
          </h3>
          {otherMatches > 0 && (
            <button onClick={() => reset(true)}>Показать во всей заявке ({otherMatches})</button>
          )}
          {size > 0 && <button onClick={() => reset()}>Сбросить фильтры</button>}
        </div>
      )}
      {total !== null && filtered.length > 0 && (
        <div className={s.total}>
          {subtotal === null ? (
            <span className={s.excluded}>
              {filtered.length === 1 ? 'Позиция не входит в итог' : 'Эти позиции не входят в итог'}
            </span>
          ) : (
            filtered.length < size && (
              <span className={s.subtotal}>
                По фильтру <b>{money(subtotal)}</b>
              </span>
            )
          )}
          <span>{count < size ? 'Предварительный итог по заявке' : 'Итого по заявке'}</span>
          <strong>{money(total)}</strong>
        </div>
      )}
    </section>
  )
}
