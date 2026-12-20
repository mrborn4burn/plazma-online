import { useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { ArrowDown, Download, FileClock, LoaderCircle } from 'lucide-react'
import { lineCost, money, summarize, type OrderState } from './order'
import { Supply } from './Supply'
import s from './Summary.module.css'

function Invoice({ invoice }: { invoice: NonNullable<OrderState['invoice']> }) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  async function download() {
    setStatus('busy')
    try {
      const response = await fetch(import.meta.env.BASE_URL + invoice.url.replace(/^\//, ''), {
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const pdf = await response.blob()
      if ((await pdf.slice(0, 5).text()) !== '%PDF-') throw new Error('Invalid document')
      const href = URL.createObjectURL(pdf)
      const link = document.createElement('a')
      link.href = href
      link.download = invoice.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(href), 30000)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }
  return (
    <>
      <button className={s.download} onClick={download} disabled={status === 'busy'}>
        {status === 'busy' ? <LoaderCircle size={19} className={s.busy} /> : <Download size={19} />}
        {status === 'busy' ? 'Загружаем…' : 'Скачать счёт'}
        <span>PDF</span>
      </button>
      {status === 'error' && (
        <p className={s.error} role="alert">
          Не удалось скачать счёт. Попробуйте ещё раз.
        </p>
      )}
    </>
  )
}

export function Summary({
  order,
  children,
  stepsButton,
  showItem,
}: {
  children: ReactNode
  order: OrderState
  stepsButton: ButtonHTMLAttributes<HTMLButtonElement>
  showItem: (id?: number) => void
}) {
  const { count, size, total } = summarize(order.items)
  const complete = size > 0 && count === size
  const paid = order.payment === 'paid'
  const item = order.highlight
  const change = item && lineCost(item)
  const priceDetails =
    item && item.unitPriceKopecks !== null
      ? `${item.quantity} ${item.unit} × ${money(item.unitPriceKopecks)}.`
      : ''
  const note = [priceDetails, order.note].filter(Boolean).join(' ')
  return (
    <div className={s.overview}>
      <section aria-label="Обработка заявки" className={'surface ' + s.status}>
        <div className={s.lead}>
          <div className={s.info}>
            <div className={s.heading}>
              <h2>{order.heading}</h2>
              <button {...stepsButton} className={s.help} aria-label="Все этапы обработки">
                <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
                  <circle cx="11" cy="11" r="11" />
                  <path
                    d="M8 8.2a3.06 2.85 0 0 1 6.1.1c0 2.32-3.1 2.23-3.1 4.21"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                  />
                  <circle cx="11" cy="15.96" r="1.2" fill="currentColor" />
                </svg>
              </button>
            </div>
            <div className={s.progressText}>
              Подобрано{' '}
              <strong>
                {count} из {size}
              </strong>{' '}
              позиций
            </div>
            <div
              className={s.meter}
              role="progressbar"
              aria-label="Подобрано позиций"
              aria-valuemin={0}
              aria-valuemax={size || 1}
              aria-valuenow={count}
              aria-valuetext={count + ' из ' + size}
            >
              {order.items.map(({ id }, i) => (
                <span key={id} className={i < count ? s.filled : undefined} />
              ))}
            </div>
            <div className={s.details}>
              {item && (
                <button className={s.itemLink} onClick={() => showItem(item.id)}>
                  <span>
                    {change == null ? 'Осталось подобрать' : 'Добавили'}{' '}
                    {item.clientName[0].toLowerCase() + item.clientName.slice(1)}
                    {change != null && (
                      <>
                        {' '}
                        · <strong>+{money(change)}</strong>
                      </>
                    )}
                  </span>
                  <ArrowDown size={15} />
                </button>
              )}
              {note && <p>{note}</p>}
            </div>
          </div>
          <Supply className={s.drawing} />
        </div>
        {children}
      </section>
      <section aria-label="Стоимость и оплата" className={'surface ' + s.financial}>
        <div className={s.top}>
          <h2>{complete ? 'Итого' : 'Предварительный итог'}</h2>
          {order.payment && (
            <span className={paid ? s.paid : s.unpaid}>
              <span className="visuallyHidden">Оплата. </span>
              <span>{paid ? 'Оплачено' : 'Не оплачено'}</span>
            </span>
          )}
        </div>
        {total === null ? (
          <p className={s.empty}>Пока не рассчитан</p>
        ) : (
          <p className={s.amount}>{money(total)}</p>
        )}
        <p className={s.description}>
          {complete ? (
            'В сумму вошли все позиции заявки.'
          ) : count ? (
            <>
              {order.invoice ? 'Счёт на ' : 'За '}
              {count} позиций. Сумма может измениться
              <span className={s.explanation}> после завершения подбора</span>.
            </>
          ) : (
            'Стоимость появится, когда мы подберём первые товары.'
          )}
        </p>
        {order.invoice ? (
          <Invoice invoice={order.invoice} />
        ) : paid ? (
          <button className={s.showItems} onClick={() => showItem()}>
            <ArrowDown size={18} />
            Показать товары
          </button>
        ) : (
          <div className={s.noFile}>
            <FileClock size={20} />{' '}
            {complete
              ? 'Готовим обновлённый счёт'
              : count
                ? 'Счёт готовится'
                : 'Счёт ещё не выставлен'}
          </div>
        )}
      </section>
    </div>
  )
}
