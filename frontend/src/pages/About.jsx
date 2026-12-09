import { useState } from 'react'
import equiposVerificados from '../assets/img/equipos verificados.png'
import asesoriaHonesta from '../assets/img/asesoria honesta.png'
import entregaRapida from '../assets/img/entrega rapida.png'

const cards = [
  {
    title: 'Equipos Verificados',
    text: 'Hardware original con garantía directa y soporte técnico local.',
    image: equiposVerificados,
  },
  {
    title: 'Asesoría Honesta',
    text: 'Te recomendamos la configuración exacta según tu presupuesto y uso real.',
    image: asesoriaHonesta,
  },
  {
    title: 'Entrega Rápida',
    text: 'Despachos seguros y entrega inmediata en tienda física.',
    image: entregaRapida,
  },
]

export default function About() {
  const [failed, setFailed] = useState({})

  return (
    <div className="section-box">
      <h2>¿Quiénes Somos?</h2>
      <p style={{ maxWidth: '680px', marginBottom: '24px', fontSize: '14px' }}>
        En TechCore nos dedicamos exclusivamente a la venta y asesoría de computadores portátiles,
        estaciones de escritorio y periféricos esenciales para estudio, oficina y desarrollo.
      </p>

      <div className="products-grid">
        {cards.map((c) => (
          <div key={c.title} className="product-card about-card">
            <h3>{c.title}</h3>
            <p style={{ fontSize: '13px' }}>{c.text}</p>
            <div className="image-slot light">
              {failed[c.title] ? (
                <span>No se pudo cargar la imagen</span>
              ) : (
                <img
                  src={c.image}
                  alt={c.title}
                  loading="lazy"
                  onError={() => setFailed((prev) => ({ ...prev, [c.title]: true }))}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
