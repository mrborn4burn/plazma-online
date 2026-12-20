import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Building2, Check, ChevronDown, CirclePlay, Copy, X } from 'lucide-react'
import { Journey } from './Journey'
import { scenarios, choices, getScenario, type Scenario } from './demo'
import { Summary } from './Summary'
import { Positions, type PositionList } from './Positions'
import s from './App.module.css'

type Panel = 'payer' | 'steps'

// Keep native modal focus and the backdrop until the exit transition has finished.
async function dismiss(dialog: HTMLDialogElement | null, afterClose?: () => void) {
  if (!dialog?.open || dialog.hasAttribute('data-closing')) return
  dialog.setAttribute('data-closing', '')
  const transitions = dialog.getAnimations()
  if (transitions.length) await Promise.allSettled(transitions.map((motion) => motion.finished))
  dialog.close()
  afterClose?.()
}

function Popup({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <dialog
      ref={(node) => {
        ref.current = node
        if (node && !node.open && !node.hasAttribute('data-closing')) node.showModal()
      }}
      aria-labelledby="popup-title"
      onClose={close}
      onCancel={(event) => {
        event.preventDefault()
        void dismiss(event.currentTarget)
      }}
      onClick={(event) => {
        if (event.target === ref.current) void dismiss(ref.current)
      }}
    >
      <div className={s.popup}>
        <div className={s.heading}>
          <h2 id="popup-title">{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={() => dismiss(ref.current)}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function CopyNumber({ orderNumber }: { orderNumber: string }) {
  const [message, setMessage] = useState('')
  const timer = useRef<number | undefined>(undefined)
  async function copy() {
    try {
      await navigator.clipboard.writeText(orderNumber)
      setMessage('Номер скопирован')
    } catch {
      setMessage('Скопируйте номер вручную')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2200)
  }
  return (
    <div className={s.copy}>
      <button
        className="icon"
        title="Скопировать номер заявки"
        aria-label="Скопировать номер заявки"
        onClick={copy}
      >
        {message === 'Номер скопирован' ? <Check /> : <Copy />}
      </button>
      <span role="status">{message}</span>
    </div>
  )
}

export default function App() {
  const [mode, setMode] = useState<Scenario>('partial')
  const [panel, setPanel] = useState<Panel | null>(null)
  const list = useRef<PositionList>(null)
  const [tour, setTour] = useState<Scenario | null>(null)
  const tourButton = useRef<HTMLButtonElement>(null)
  const active = tour ?? mode
  const select = tour ? setTour : setMode
  const order = getScenario(active)

  function endTour() {
    setTour(null)
    tourButton.current?.focus()
  }

  useEffect(() => {
    if (!tour || panel) return
    function escape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !(event.target instanceof HTMLInputElement)
      )
        endTour()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [tour, panel])
  const { payer } = order

  return (
    <>
      <a href="#content" className="skip">
        К заявке
      </a>
      <header className={s.header}>
        <div className={'container ' + s.bar}>
          <img
            className={s.brand}
            src="./logo.svg?v=2"
            width="221"
            height="40"
            alt="PlazmaOnline"
            draggable={false}
          />
          <span className={s.sub}>Кабинет покупателя</span>
          <button
            className={s.payer}
            aria-haspopup="dialog"
            aria-expanded={panel === 'payer'}
            onClick={() => setPanel('payer')}
          >
            <span className={s.office}>
              <Building2 size={19} />
            </span>
            <span className={s.company}>{payer.name}</span>
            <span className={s.short}>Реквизиты</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <main className="container" id="content">
        <div className={s.title}>
          <div className={s.heading}>
            <h1>Заявка №{order.number}</h1>
            <CopyNumber orderNumber={order.number} />
          </div>
          <button
            ref={tourButton}
            className={s.tour}
            aria-label={tour ? 'Выйти из тура' : 'Обучающий тур'}
            onClick={tour ? endTour : () => setTour('received')}
          >
            {tour ? <X size={17} /> : <CirclePlay size={17} />}
            <span className={s.full}>{tour ? 'Выйти из тура' : 'Обучающий тур'}</span>
            <span className={s.compact}>{tour ? 'Выйти' : 'Тур'}</span>
          </button>
        </div>
        <Summary
          order={order}
          showSteps={() => setPanel('steps')}
          showItem={(id) => list.current?.reveal(id)}
        >
          <Journey active={active} select={select} touring={!!tour} onFinish={endTour} />
        </Summary>
        <div className="visuallyHidden" role="status">
          {order.heading}. {scenarios[active].help}
        </div>
        <Positions ref={list} key={active} items={order.items} shipped={order.shipped} />
      </main>
      <footer className={'container ' + s.footer}>
        <span>Демонстрационный кабинет · Все данные учебные</span>
        <a href="#content">
          <ArrowUp size={16} />К началу заявки
        </a>
      </footer>
      {panel === 'payer' && (
        <Popup title="Реквизиты плательщика" close={() => setPanel(null)}>
          <p className={s.org}>{payer.name}</p>
          <dl>
            {Object.entries({
              ИНН: payer.inn,
              КПП: payer.kpp,
              Адрес: payer.address,
              'Эл. почта': payer.email,
            }).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Popup>
      )}
      {panel === 'steps' && (
        <Popup title="Этапы обработки" close={() => setPanel(null)}>
          <ol className={s.allSteps}>
            {choices.map((key, index) => (
              <li key={key}>
                <button
                  aria-current={key === active ? 'step' : undefined}
                  onClick={(event) =>
                    dismiss(event.currentTarget.closest('dialog'), () => select(key))
                  }
                >
                  <strong>{scenarios[key].label}</strong>
                  <span>
                    {key === active
                      ? 'Сейчас'
                      : index < choices.indexOf(active)
                        ? 'Пройдено'
                        : 'Далее'}
                  </span>
                  <small>{scenarios[key].help}</small>
                </button>
              </li>
            ))}
          </ol>
        </Popup>
      )}
    </>
  )
}
