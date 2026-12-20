import { useState, useRef, useImperativeHandle, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, ChevronRight, Clock3, Search, SearchX, Truck, X } from 'lucide-react'
import {
  filterItems,
  lineCost,
  money,
  shippingGroups,
  summarize,
  type StatusFilter,
  type ShippingFilter,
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

function Shipping({ eta, shipped }: { eta: string | null; shipped: boolean }) {
  if (shipped)
    return (
      <span className={s.shipped}>
        Отгружено{eta && <small>План · {shortEta(eta)} после оплаты</small>}
      </span>
    )
  if (!eta) return <span className={s.missing}>Уточняется</span>
  return (
    <>
      {shortEta(eta)}
      <small>после оплаты</small>
    </>
  )
}

function Lines({ items, shipped }: { items: Position[]; shipped: boolean }) {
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
                  <Shipping eta={item.shippingEta} shipped={shipped} />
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
                  <Shipping eta={item.shippingEta} shipped={shipped} />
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
  select: (filter: ShippingFilter) => void
}) {
  return (
    <div role="group" aria-label="Отгрузка после оплаты" className={s.schedule}>
      <p>Отгрузка после оплаты</p>
      {shippingGroups(items).map(({ eta, size, total }) => (
        <button key={eta ?? 'unknown'} onClick={() => select({ eta })}>
          <span>{eta ? shortEta(eta) : 'Срок уточняется'}</span>
          <span>{positionCount(size)}</span>
          <strong>{total === null ? 'Цена уточняется' : money(total)}</strong>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  )
}

export type PositionList = { reveal(id?: number): void }

export function Positions({
  items,
  shipped,
  ref,
}: {
  items: Position[]
  shipped: boolean
  ref: Ref<PositionList>
}) {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [shipping, setShipping] = useState<ShippingFilter | null>(null)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const list = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const searchButton = useRef<HTMLButtonElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const { size, count, total } = summarize(items)
  const matches = filterItems(items, 'all', query)
  const inTab = filterItems(matches, filter, '')
  const inPeriod = shipping ? filterItems(matches, shipping, '') : matches
  const matched = inPeriod.filter((item) => item.status === 'matched').length
  const filtered = shipping ? filterItems(inPeriod, filter, '') : inTab
  const expanded = searchOpen || Boolean(query)
  const subtotal = summarize(filtered).total
  const canGroup = !shipped && count > 0 && inTab.length > 0
  const showSchedule = scheduleOpen && canGroup
  const otherMatches = filtered.length === 0 && (query.trim() || shipping) ? matches.length : 0
  const filters = [
    ['all', 'Все', inPeriod.length],
    ['matched', 'Подобраны', matched],
    ['pending', 'Ожидают подбора', inPeriod.length - matched],
  ] as const

  function choose(next: StatusFilter) {
    setFilter(next)
    setScheduleOpen(false)
  }

  useImperativeHandle(ref, () => ({
    reveal(id) {
      // Restore filtered-out rows before choosing the visible table or card.
      flushSync(() => {
        choose('all')
        setShipping(null)
        setQuery('')
        setSearchOpen(false)
      })
      // Measure against the final layout even if a filter panel is mid-collapse.
      list.current?.querySelectorAll('[data-open="false"]').forEach((panel) => {
        panel.getAnimations().forEach((motion) => motion.finish())
      })
      if (id === undefined) {
        const heading = list.current?.querySelector('h2')
        heading?.focus({ preventScroll: true })
        heading?.scrollIntoView({ block: 'start' })
        return
      }
      const matches = list.current?.querySelectorAll<HTMLElement>('[data-position="' + id + '"]')
      const row = Array.from(matches ?? []).find((node) => node.getClientRects().length)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center' })
    },
  }))

  function selectShipping(next: ShippingFilter | null) {
    setShipping(next)
    setScheduleOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }

  function closeSchedule(event: React.KeyboardEvent) {
    if (event.key === 'Escape' && showSchedule) {
      event.preventDefault()
      setScheduleOpen(false)
      toggle.current?.focus({ preventScroll: true })
    }
  }

  function reset(keepQuery = false) {
    flushSync(() => {
      choose('all')
      setShipping(null)
      if (!keepQuery) setQuery('')
      setSearchOpen(true)
    })
    input.current?.focus()
  }

  function toggleSearch() {
    if (expanded) {
      setSearchOpen(false)
      setQuery('')
      searchButton.current?.focus()
    } else {
      flushSync(() => setSearchOpen(true))
      input.current?.focus()
    }
  }

  return (
    <section ref={list} aria-labelledby="items-heading" className={'surface ' + s.list}>
      <div className={s.toolbar}>
        <h2 id="items-heading" tabIndex={-1}>
          Состав заявки
        </h2>
        {!shipped && count > 0 && (
          <button
            ref={toggle}
            className={s.shippingToggle}
            aria-label="Сроки отгрузки"
            aria-expanded={showSchedule}
            aria-controls="shipping-options"
            onKeyDown={closeSchedule}
            disabled={!canGroup}
            onClick={() => setScheduleOpen(!scheduleOpen)}
          >
            <Truck size={17} />
            <span>
              Сроки<span className={s.long}> отгрузки</span>
            </span>
            <ChevronDown size={15} />
          </button>
        )}
        <button
          ref={searchButton}
          className={'icon ' + s.searchToggle}
          aria-label={expanded ? 'Закрыть поиск' : 'Поиск по товарам'}
          aria-controls="product-search"
          aria-expanded={expanded}
          onClick={toggleSearch}
        >
          {expanded ? <X /> : <Search />}
        </button>
        <div id="product-search" data-open={expanded} className={s.searchPanel}>
          <div className={s.clip}>
            <div className={s.search}>
              <Search size={17} />
              <input
                ref={input}
                type="search"
                placeholder="Поиск по названию или артикулу"
                aria-label="Поиск по названию или артикулу"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && searchButton.current?.offsetWidth) {
                    event.preventDefault()
                    toggleSearch()
                  }
                }}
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
          </div>
        </div>
        <div
          id="shipping-options"
          data-open={showSchedule}
          className={s.shippingPanel}
          inert={!showSchedule}
          onKeyDown={closeSchedule}
        >
          <div className={s.clip}>
            <ShippingSummary items={inTab} select={selectShipping} />
          </div>
        </div>
        <div className={s.filters} role="group" aria-label="Отбор позиций">
          {filters.map(([key, label, value]) => (
            <button key={key} aria-pressed={key === filter} onClick={() => choose(key)}>
              {label} <span>{value}</span>
            </button>
          ))}
        </div>
      </div>
      {shipping && (
        <div className={s.selection}>
          <Truck size={17} />
          <span>
            {shipping.eta
              ? 'Отгрузка через ' + shipping.eta.replace('-', '–')
              : 'Срок отгрузки уточняется'}
          </span>
          <button
            className="icon"
            aria-label="Сбросить срок отгрузки"
            onClick={() => selectShipping(null)}
          >
            <X />
          </button>
        </div>
      )}
      <span className="visuallyHidden" role="status">
        Показано позиций {filtered.length} из {size}
      </span>
      {filtered.length > 0 ? (
        <Lines items={filtered} shipped={shipped} />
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
