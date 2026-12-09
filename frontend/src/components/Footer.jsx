export default function Footer({ setCurrentPage }) {
  const go = (page) => (e) => {
    e.preventDefault()
    setCurrentPage(page)
  }

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <h3>TechCore</h3>
            <p>Venta de laptops, equipos de escritorio y accesorios de cómputo.</p>
          </div>

          <div>
            <h3>Navegación</h3>
            <div className="footer-links">
              <a href="#inicio" onClick={go('inicio')}>Inicio</a>
              <a href="#nosotros" onClick={go('nosotros')}>¿Quiénes Somos?</a>
              <a href="#contacto" onClick={go('contacto')}>Contacto</a>
              <a href="#login" onClick={go('login')}>Iniciar Sesión</a>
            </div>
          </div>

          <div>
            <h3>Contacto</h3>
            <p>Medellín, Colombia</p>
            <p>Tel: +57 (604) 555-0192</p>
            <p>ventas@techcore.com</p>
          </div>

          <div>
            <h3>Ubicación</h3>
            <iframe
              title="Mapa TechCore"
              className="footer-map"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3966.1222073449103!2d-75.57092368523073!3d6.247622995477758!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8e4428f8c0835c57%3A0x60837959b7d265a7!2sMedell%C3%ADn%2C%20Antioquia!5e0!3m2!1ses!2sco!4v1700000000000"
              loading="lazy"
            />
          </div>
        </div>

        <div className="footer-bottom">
          © {new Date().getFullYear()} TechCore Computadores. Todos los derechos reservados.
        </div>
      </div>
    </footer>
  )
}
