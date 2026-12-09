const services = [
  {
    title: 'Asesoría tecnológica',
    description: 'Orientación para elegir equipos y accesorios según tus necesidades de estudio, trabajo o entretenimiento.',
    conditions: 'Atención virtual o en tienda, previa solicitud.',
    icon: '💡',
  },
  {
    title: 'Configuración inicial',
    description: 'Preparación de tu equipo nuevo, instalación de actualizaciones y recomendaciones de uso.',
    conditions: 'Disponible para equipos comprados en TechCore. Precio según el equipo.',
    icon: '⚙️',
  },
  {
    title: 'Soporte técnico',
    description: 'Diagnóstico y acompañamiento para resolver inconvenientes de hardware o software.',
    conditions: 'El diagnóstico y el alcance se confirman antes de iniciar el servicio.',
    icon: '🛠️',
  },
]

export default function Services({ onContact }) {
  return (
    <section className="section">
      <div className="container">
        <span className="eyebrow">TechCore</span>
        <h1 className="section-title">Servicios</h1>
        <p className="section-sub">Acompañamiento para que aproveches mejor tu tecnología.</p>
        <div className="services-grid">
          {services.map((service) => (
            <article className="info-card service-card" key={service.title}>
              <span className="service-icon" aria-hidden="true">{service.icon}</span>
              <h2>{service.title}</h2>
              <p>{service.description}</p>
              <p><strong>Condiciones:</strong> {service.conditions}</p>
              <button type="button" className="btn btn-primary" onClick={onContact}>Solicitar servicio</button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
