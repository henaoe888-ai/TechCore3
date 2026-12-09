
import { useState } from 'react'

function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  )
}

export default function Navbar({ currentPage, setCurrentPage, currentUser, onLogout, cartCount, onOpenCart }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const isStaff = currentUser && (currentUser.role === 'Administrador' || currentUser.role === 'Empleado')

  const navigate = (page) => {
    setCurrentPage(page)
    setMenuOpen(false)
  }

  const links = [
    { id: 'inicio', label: 'Inicio' },
    { id: 'servicios', label: 'Servicios' },
    { id: 'nosotros', label: '¿Quiénes Somos?' },
    { id: 'contacto', label: 'Contacto' },
  ]

  return (
    <header className="navbar navbar-expand-lg navbar-dark">
      <div className="container navbar-inner">
        <a
          href="#inicio"
          className="brand"
          onClick={(e) => {
            e.preventDefault()
            navigate('inicio')
          }}
        >
          <span className="brand-mark"><Logo /></span>
          <span>TechCore</span>
        </a>

        <button
          type="button"
          className="navbar-toggler"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="navbar-toggler-icon" />
        </button>

        <nav id="primary-navigation" className={`navbar-collapse nav-links ${menuOpen ? 'show' : ''}`}>
          {links.map((l) => (
            <button
              key={l.id}
              className={`nav-btn ${currentPage === l.id ? 'active' : ''}`}
              onClick={() => navigate(l.id)}
            >
              {l.label}
            </button>
          ))}

          {currentUser ? (
            <>
              {!isStaff && (
                <>
                  <button className="btn" onClick={() => navigate('cliente')}>
                    Mi panel
                  </button>
                  <button type="button" className="cart-pill" onClick={() => { onOpenCart(); setMenuOpen(false) }}>
                    Carrito ({cartCount})
                  </button>
                </>
              )}
              {isStaff && (
                <button className="btn" onClick={() => navigate('admin')}>
                  Panel ({currentUser.role})
                </button>
              )}
              <span className="user-hello">
                Hola, <strong>{currentUser.nombre}</strong>
              </span>
              <button className="btn btn-danger" onClick={() => { onLogout(); setMenuOpen(false) }}>
                Salir
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => navigate('login')}>
              Iniciar Sesión
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
