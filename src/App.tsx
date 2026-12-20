import { useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Building2, Check, ChevronDown, Copy, SlidersHorizontal, X } from 'lucide-react'
import { steps } from './order'
import { scenarios, choices, getScenario, type Scenario } from './demo'
import { Summary } from './Summary'
import { Positions, type PositionList } from './Positions'
import s from './App.module.css'

type Panel = 'demo' | 'payer' | 'steps'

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
        if (node && !node.open) node.showModal()
      }}
      aria-labelledby="popup-title"
      onClose={close}
      onClick={(event) => {
        if (event.target === ref.current) ref.current?.close()
      }}
    >
      <div className={s.popup}>
        <div className={s.heading}>
          <h2 id="popup-title">{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={() => ref.current?.close()}>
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
  const order = getScenario(mode)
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
          <button className={s.payer} aria-haspopup="dialog" onClick={() => setPanel('payer')}>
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
            className={s.demo}
            aria-label="Демо-сценарий"
            aria-haspopup="dialog"
            onClick={() => setPanel('demo')}
          >
            <SlidersHorizontal size={16} />
            <span>
              Демо<span className={s.full}>-сценарий</span>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
        <Summary
          key={mode}
          order={order}
          showSteps={() => setPanel('steps')}
          showItem={(id) => list.current?.reveal(id)}
        />
        <div className="visuallyHidden" role="status">
          {order.heading}. {order.note}
        </div>
        <Positions ref={list} key={'list-' + mode} items={order.items} shipped={order.shipped} />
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
            {steps.map(({ label, help }, i) => (
              <li key={label} aria-current={i === order.step ? 'step' : undefined}>
                <strong>{label}</strong>{' '}
                {order.shipped || i < order.step
                  ? '· Пройдено'
                  : i === order.step
                    ? '· Сейчас'
                    : ''}
                <p className={s.note}>{help}</p>
              </li>
            ))}
          </ol>
        </Popup>
      )}
      {panel === 'demo' && (
        <Popup title="Демо-сценарий" close={() => setPanel(null)}>
          <p className={s.note}>
            Посмотрите, как меняется заявка на разных этапах. Выбор влияет только на демонстрацию.
          </p>
          <div className={s.choices}>
            {choices.map((key) => (
              <button
                key={key}
                aria-pressed={key === mode}
                onClick={(e) => {
                  e.currentTarget.closest('dialog')?.close()
                  setMode(key)
                }}
              >
                <span>
                  {scenarios[key].name}
                  <small>{scenarios[key].detail}</small>
                </span>
                {mode === key && <Check size={19} />}
              </button>
            ))}
          </div>
        </Popup>
      )}
    </>
  )
}
