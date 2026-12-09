import { useCallback, useEffect, useState } from 'react'

export default function useCarousel(total, delay = 3500) {
  const [current, setCurrent] = useState(0)
  const [dragging, setDragging] = useState(false)

  const next = useCallback(() => setCurrent((prev) => (prev + 1) % total), [total])
  const prev = useCallback(() => setCurrent((p) => (p - 1 + total) % total), [total])

  useEffect(() => {
    if (dragging || total < 2) return undefined
    const timer = setTimeout(next, delay)
    return () => clearTimeout(timer)
  }, [current, dragging, delay, total, next])

  return { current, setCurrent, next, prev, setDragging }
}
