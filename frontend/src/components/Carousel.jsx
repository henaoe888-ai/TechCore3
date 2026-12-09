import { useRef } from 'react'
import { carouselSlides } from '../data/mockData'
import useCarousel from '../hooks/useCarousel'

const SWIPE_MIN = 50
const AUTOPLAY_MS = 3500

export default function Carousel() {
  const total = carouselSlides.length
  const { current, setCurrent, next, prev, setDragging } = useCarousel(total, AUTOPLAY_MS)
  const startX = useRef(null)

  const onPointerDown = (e) => {
    startX.current = e.clientX
    setDragging(true)
  }

  const onPointerUp = (e) => {
    if (startX.current === null) return
    const diff = e.clientX - startX.current
    startX.current = null
    setDragging(false)
    if (Math.abs(diff) >= SWIPE_MIN) {
      if (diff < 0) next()
      else prev()
    }
  }

  const cancelSwipe = () => {
    startX.current = null
    setDragging(false)
  }

  return (
    <div className="carousel-box">
      <div
        className="carousel-viewport"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={cancelSwipe}
        onPointerCancel={cancelSwipe}
      >
        <div className="carousel-track" style={{ transform: `translateX(-${current * 100}%)` }}>
          {carouselSlides.map((slide) => (
            <div
              key={slide.id}
              className={`carousel-slide ${slide.image ? 'has-image' : ''}`}
              aria-hidden={slide.id - 1 !== current}
            >
              <div className="carousel-info">
                <span className="badge">Destacado {slide.id} de {total}</span>
                <h2>{slide.title}</h2>
                <p>{slide.description}</p>
              </div>

              {slide.image && (
                <div className="carousel-media">
                  <img src={slide.image} alt={slide.title} draggable="false" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="carousel-controls">
        <div className="dots">
          {carouselSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Diapositiva ${idx + 1}`}
              className={`dot ${idx === current ? 'active' : ''}`}
              onClick={() => setCurrent(idx)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
