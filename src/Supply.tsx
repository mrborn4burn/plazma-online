import { useEffect, useRef, useState } from 'react'
import { assembledAt, createAssembly, duration, illustration } from './assembly'

export function Supply({ className }: { className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const [phase, setPhase] = useState<'preparing' | 'playing' | 'settling' | 'done'>('preparing')

  useEffect(() => {
    const surface = canvas.current!
    const still = image.current!
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) {
      setPhase('done')
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    let frame = 0
    function stop() {
      controller.abort()
      cancelAnimationFrame(frame)
    }
    function finish() {
      if (signal.aborted) return
      stop()
      still.style.removeProperty('opacity')
      setPhase('done')
    }
    motion.addEventListener('change', finish, { signal })
    surface.addEventListener('webglcontextlost', finish, { signal })
    createAssembly(surface, signal)
      .then((draw) => {
        if (!draw || signal.aborted) return finish()
        const start = performance.now()
        let assembled = false
        const tick = (now: number) => {
          const elapsed = Math.max(0, now - start)
          if (elapsed >= duration) return finish()
          if (elapsed < assembledAt) {
            draw(elapsed)
          } else {
            // Blend only the finished artwork. Let the SVG settle before removing WebGL.
            if (!assembled) {
              draw(assembledAt)
              assembled = true
              setPhase('settling')
            }
            const t = Math.min(1, (elapsed - assembledAt) / 160)
            const blend = t * t * (3 - 2 * t)
            still.style.opacity = String(blend)
            surface.style.opacity = String(1 - blend)
          }
          frame = requestAnimationFrame(tick)
        }
        tick(start)
        setPhase('playing')
      })
      .catch(finish)
    return stop
  }, [])

  return (
    <span className={className} aria-hidden="true">
      <img
        ref={image}
        src={illustration}
        alt=""
        hidden={phase === 'preparing' || phase === 'playing'}
      />
      {phase !== 'done' && (
        <canvas ref={canvas} width="720" height="548" hidden={phase === 'preparing'} />
      )}
    </span>
  )
}
