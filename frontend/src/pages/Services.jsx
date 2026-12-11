import asesoriaImage from '../assets/img/servicio-imagen1.png'
import configuracionImage from '../assets/img/servicio-imagen2.png'
import soporteImage from '../assets/img/servicio-imagen3.png'

const services = [
  {
    title: 'Asesoría tecnológica',
    description: 'Orientación para elegir equipos y accesorios según tus necesidades de estudio, trabajo o entretenimiento.',
    conditions: 'Atención virtual o en tienda, previa solicitud.',
    image: asesoriaImage,
    imageAlt: 'Asesoría personalizada sobre equipos tecnológicos',
  },
  {
    title: 'Configuración inicial',
    description: 'Preparación de tu equipo nuevo, instalación de actualizaciones y recomendaciones de uso.',
    conditions: 'Disponible para equipos comprados en TechCore. Precio según el equipo.',
    image: configuracionImage,
    imageAlt: 'Computador portátil listo para configurar',
  },
  {
    title: 'Soporte técnico',
    description: 'Diagnóstico y acompañamiento para resolver inconvenientes de hardware o software.',
    conditions: 'El diagnóstico y el alcance se confirman antes de iniciar el servicio.',
    image: soporteImage,
    imageAlt: 'Equipo tecnológico para soporte técnico',
  },
]

export default function Services({ onContact }) {
  return (
    <section className="section services-page">
      <div className="container">
        <header className="services-intro">
          <span className="eyebrow">Soluciones TechCore</span>
          <h1 className="section-title">Tecnología que te acompaña</h1>
          <p className="section-sub">
            Asesoría, configuración y soporte para que tu equipo esté listo para lo que necesitas.
          </p>
        </header>
        <div className="services-grid">
          {services.map((service, index) => (
            <article className="info-card service-card" key={service.title}>
              <div className="service-image-wrap">
                <img
                  className="service-image"
                  src={service.image}
                  alt={service.imageAlt}
                  loading="lazy"
                />
                <span className="service-number">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="service-content">
                <h2>{service.title}</h2>
                <p className="service-description">{service.description}</p>
                <div className="service-conditions">
                  <strong>Información del servicio</strong>
                  <p>{service.conditions}</p>
                </div>
                <button type="button" className="btn btn-primary" onClick={onContact}>
                  Solicitar servicio
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
