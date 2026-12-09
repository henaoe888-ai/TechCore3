
import imagen1 from '../assets/img/imagen1.png'

export default function HeroBanner({ onExplore }) {
  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-content">
          <h1 className="hero-title">TechCore Computadores</h1>
          <p className="hero-subtitle">
            Tienda especializada en laptops, computadores de escritorio y accesorios esenciales.
            Diseño limpio, directo y sin complicaciones.
          </p>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={onExplore}>
              Ver catálogo disponible
            </button>
          </div>

          <ul className="hero-points">
            <li>Garantía de 12 meses</li>
            <li>Soporte técnico local</li>
            <li>Entrega en tienda</li>
          </ul>
        </div>

        {}
        <div className="image-slot">
          {imagen1 ? (
            <img src={imagen1} alt="TechCore" />
          ) : (
            <span>Espacio para imagen</span>
          )}
        </div>
      </div>
    </section>
  )
}
