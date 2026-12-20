import { useEffect, useRef, useState } from 'react'
import { createAssembly, duration, illustration } from './assembly'

export function Supply({ className }: { className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<'preparing' | 'playing' | 'done'>('preparing')

  useEffect(() => {
    const surface = canvas.current!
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
      setPhase('done')
    }
    motion.addEventListener('change', finish, { signal })
    surface.addEventListener('webglcontextlost', finish, { signal })
    createAssembly(surface, signal)
      .then((draw) => {
        if (!draw || signal.aborted) return finish()
        const start = performance.now()
        const tick = (now: number) => {
          const elapsed = Math.max(0, now - start)
          if (elapsed >= duration) return finish()
          draw(elapsed)
          frame = requestAnimationFrame(tick)
        }
        tick(start)
        setPhase('playing')
      })
      .catch(finish)
    return stop
  }, [])

  return (
    <>
      <img className={className} src={illustration} alt="" hidden={phase !== 'done'} />
      {phase !== 'done' && (
        <canvas
          ref={canvas}
          className={className}
          width="720"
          height="548"
          aria-hidden="true"
          hidden={phase !== 'playing'}
        />
      )}
    </>
  )
}
