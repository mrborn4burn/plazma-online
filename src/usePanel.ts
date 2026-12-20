import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react'

type Panel = 'steps' | 'payer'
type OpenPanel = { name: Panel; anchor: HTMLButtonElement; keyboard: boolean }

const phone = window.matchMedia('(max-width: 740px)')
function subscribe(notify: () => void) {
  phone.addEventListener('change', notify)
  return () => phone.removeEventListener('change', notify)
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

function position(dialog: HTMLDialogElement, { anchor, name }: OpenPanel) {
  const rect = anchor.getBoundingClientRect()
  const { clientWidth: width, clientHeight: height } = document.documentElement
  if (rect.bottom <= 0 || rect.top >= height) return false

  const gap = 10
  const edge = 12
  const panelWidth = dialog.offsetWidth
  const right = name === 'steps' && rect.right + gap + panelWidth <= width - edge
  const center = rect.left + rect.width / 2
  const below = name === 'payer' ? rect.right - panelWidth : center - panelWidth / 2
  const left = right ? rect.right + gap : clamp(below, edge, width - edge - panelWidth)
  const middle = rect.top + rect.height / 2
  const top = right
    ? clamp(middle - 30, edge, height - edge - dialog.offsetHeight)
    : rect.bottom + gap
  // The payer control includes the company name. Point at the action on its right.
  const target = name === 'payer' ? Math.max(center, rect.right - 60) : center
  const pointer = right ? middle - top : target - left
  dialog.dataset.side = right ? 'right' : 'below'
  dialog.style.left = Math.round(left) + 'px'
  dialog.style.top = Math.round(top) + 'px'
  dialog.style.setProperty('--pointer', Math.round(pointer) + 'px')
  dialog.style.setProperty('--available', height - edge - (right ? edge : top) + 'px')
  return true
}

export function usePanel() {
  const [open, setOpen] = useState<OpenPanel | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const mobile = useSyncExternalStore(
    subscribe,
    () => phone.matches || !('showPopover' in HTMLElement.prototype),
  )

  const dismiss = useCallback(
    async (restore = true, afterClose?: () => void) => {
      const dialog = ref.current
      if (!open || !dialog || dialog.hasAttribute('data-closing')) return
      dialog.setAttribute('data-closing', '')
      const transitions = dialog.getAnimations()
      if (transitions.length) await Promise.allSettled(transitions.map((motion) => motion.finished))
      // A click on the other trigger can already have opened the next panel.
      if (dialog !== ref.current) return
      if (dialog.open) dialog.close()
      else dialog.hidePopover()
      setOpen(null)
      if (restore) open.anchor.focus({ preventScroll: true })
      afterClose?.()
    },
    [open],
  )

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    if (mobile) {
      if (!dialog.open) dialog.showModal()
      return
    }

    if (!dialog.matches(':popover-open')) dialog.showPopover()
    const place = () => {
      if (!position(dialog, open)) void dismiss(false)
    }
    place()
    const buttons = dialog.querySelectorAll('button')
    const initial = dialog.querySelector<HTMLButtonElement>('[aria-current="step"]') ?? buttons[0]
    initial?.focus({ preventScroll: true })
    initial?.scrollIntoView({ block: 'nearest', behavior: 'instant' })

    const outside = (event: Event) => {
      const path = event.composedPath()
      if (!path.includes(dialog) && !path.includes(open.anchor)) void dismiss(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void dismiss()
      } else if (event.key === 'Tab') {
        const boundary = event.shiftKey ? buttons[0] : buttons[buttons.length - 1]
        if (event.target !== boundary) return
        // Continue tabbing from the opener rather than the end of the document.
        if (event.shiftKey) event.preventDefault()
        open.anchor.focus({ preventScroll: true })
        void dismiss(false)
      }
    }
    const observer = new ResizeObserver(place)
    observer.observe(open.anchor)
    observer.observe(dialog)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, mobile, dismiss])

  function trigger(name: Panel) {
    const expanded = open?.name === name
    return {
      'aria-haspopup': 'dialog' as const,
      'aria-expanded': expanded,
      'aria-controls': expanded ? 'order-panel' : undefined,
      onClick(event: MouseEvent<HTMLButtonElement>) {
        if (expanded) return void dismiss()
        // A new click takes priority over an unfinished smooth jump to the products.
        if (!mobile) window.scrollTo({ top: window.scrollY, behavior: 'instant' })
        setOpen({ name, anchor: event.currentTarget, keyboard: event.detail === 0 })
      },
    }
  }
  return { panel: open?.name, keyboard: open?.keyboard, mobile, ref, trigger, dismiss }
}
