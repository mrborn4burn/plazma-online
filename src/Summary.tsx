import { useState } from 'react'
import { ArrowDown, Check, CircleHelp, Download, FileClock, LoaderCircle } from 'lucide-react'
import { lineCost, money, steps, summarize, type OrderState } from './order'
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
  showSteps,
  showItem,
}: {
  order: OrderState
  showSteps: () => void
  showItem: (id?: number) => void
}) {
  const { count, size, total } = summarize(order.items)
  const complete = size > 0 && count === size
  const paid = order.payment === 'paid'
  const item = order.highlight
  const change = item && lineCost(item)
  return (
    <div className={s.overview}>
      <section aria-label="Обработка заявки" className={'surface ' + s.status}>
        <div className={s.lead}>
          <div className={s.info}>
            <div className={s.heading}>
              <h2>{order.heading}</h2>
              <button
                className="icon"
                aria-haspopup="dialog"
                aria-label="Все этапы обработки"
                title="Все этапы обработки"
                onClick={showSteps}
              >
                <CircleHelp />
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
            <p>
              {item && item.unitPriceKopecks !== null && (
                <>
                  {item.quantity} {item.unit} × {money(item.unitPriceKopecks)}.{' '}
                </>
              )}
              {order.note}
            </p>
          </div>
          <Supply className={s.drawing} />
        </div>
        <ol className={s.steps} aria-label="Этапы обработки" data-complete={order.shipped}>
          {steps.map(({ label }, i) => (
            <li
              key={label}
              aria-current={i === order.step ? 'step' : undefined}
              className={
                order.shipped || i < order.step ? s.done : i === order.step ? s.current : ''
              }
            >
              <span className={s.marker}>
                {(order.shipped || i < order.step) && <Check size={13} strokeWidth={3.2} />}
              </span>
              <span className="visuallyHidden">
                {order.shipped || i < order.step
                  ? 'Пройдено. '
                  : i === order.step
                    ? 'Сейчас. '
                    : 'Далее. '}
              </span>
              <span className={s.stepLabel}>{label}</span>
            </li>
          ))}
        </ol>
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
        {!order.payment && <p className={s.caption}>Оплата пока не требуется</p>}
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
