import { useLayoutEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Check, MousePointerClick, X } from 'lucide-react'
import { choices, scenarios, type Scenario } from './demo'
import s from './Journey.module.css'

export function Journey({
  active,
  select,
  touring,
  onFinish,
}: {
  active: Scenario
  select: (stage: Scenario) => void
  touring: boolean
  onFinish: () => void
}) {
  const index = choices.indexOf(active)
  const next = choices[index + 1]
  const previous = choices[index - 1]
  const start = Math.max(0, Math.min(index - 1, choices.length - 3))
  const target = useRef<HTMLButtonElement>(null)
  const finish = useRef<HTMLButtonElement>(null)
  const guide = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const button = target.current
    const tip = guide.current
    const host = tip?.parentElement
    if (!button || !tip || !host) return

    // Anchor the pointer to the actual button, including in the compact three-step layout.
    const place = () => {
      const box = button.getBoundingClientRect()
      const bounds = host.getBoundingClientRect()
      const center = box.left + box.width / 2 - bounds.left
      const left = Math.max(
        0,
        Math.min(center - tip.offsetWidth / 2, bounds.width - tip.offsetWidth),
      )
      const gap = 18
      const space = tip.offsetHeight + gap + 12
      const above =
        box.top >= space &&
        (box.bottom + space > innerHeight || (active === 'partial' && bounds.width < 500))
      tip.dataset.side = above ? 'above' : 'below'
      tip.style.left = left + 'px'
      tip.style.top =
        (above ? box.top - gap - tip.offsetHeight : box.bottom + gap) -
        bounds.top -
        host.clientTop +
        'px'
      tip.style.setProperty('--pointer', center - left + 'px')
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(button)
    resize.observe(host)
    resize.observe(tip)
    window.addEventListener('resize', place)

    const visibility = new IntersectionObserver(([entry]) => {
      host.toggleAttribute('data-away', !entry.isIntersecting)
    })
    visibility.observe(button)
    const focus = finish.current ?? button
    focus.focus({ preventScroll: true })
    // Reserve the full height even while the hint is scaling into view.
    const tipTop = host.getBoundingClientRect().top + host.clientTop + tip.offsetTop
    const anchor = button.getBoundingClientRect()
    const top = Math.min(tipTop, anchor.top) - 12
    const bottom = Math.max(tipTop + tip.offsetHeight, anchor.bottom) + 12
    if (bottom - top > innerHeight) focus.scrollIntoView({ block: 'center' })
    else if (top < 0) window.scrollBy(0, top)
    else if (bottom > innerHeight) window.scrollBy(0, bottom - innerHeight)

    return () => {
      resize.disconnect()
      visibility.disconnect()
      window.removeEventListener('resize', place)
      host.removeAttribute('data-away')
    }
  }, [active, touring])

  return (
    <div className={s.journey}>
      <ol className={s.steps} aria-label="Этапы обработки">
        {choices.map((key, i) => {
          const stage = scenarios[key]
          const done = i < index || active === 'shipped'
          const highlight = touring && key === (next ?? active)
          return (
            <li
              key={key}
              className={i < start || i >= start + 3 ? s.outside : undefined}
              data-done={done}
            >
              <button
                ref={highlight ? target : null}
                data-highlighted={highlight || undefined}
                aria-current={key === active ? 'step' : undefined}
                aria-describedby={highlight && next ? 'tour-tip' : undefined}
                title={touring ? undefined : stage.help}
                onClick={() => select(key)}
              >
                <span className={s.marker} aria-hidden="true">
                  {done ? <Check size={13} /> : key === next ? <ArrowRight size={14} /> : null}
                </span>
                <span className={s.label}>{stage.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {touring && (
        <section key={active} ref={guide} className={s.guide} aria-label="Обучающий тур">
          <div className={s.stepCount}>
            <MousePointerClick size={18} />
            Шаг {index + 1} из {choices.length}
          </div>
          {previous && (
            <button className={s.back} onClick={() => select(previous)}>
              <ArrowLeft size={16} /> Назад
            </button>
          )}
          <button className={s.close} aria-label="Закрыть тур" onClick={onFinish}>
            <X size={18} />
          </button>
          <p id="tour-tip">
            {scenarios[active].tip}
            {next && (
              <>
                {' '}
                <strong>«{scenarios[next].label}»</strong>.
              </>
            )}
          </p>
          {!next && (
            <button
              className={s.finish}
              ref={finish}
              aria-describedby="tour-tip"
              onClick={onFinish}
            >
              Завершить тур
            </button>
          )}
        </section>
      )}
    </div>
  )
}
