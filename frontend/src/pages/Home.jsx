import { useState, useRef } from 'react'
import { FaGithub, FaDiscord, FaXTwitter, FaFacebook } from 'react-icons/fa6'
import HeroBanner from '../components/HeroBanner'
import Carousel from '../components/Carousel'

const CATEGORIES = ['Todos', 'Laptops', 'Escritorio', 'Accesorios']
const money = (value) => `$${value.toLocaleString('es-CO')}`

export default function Home({ products, onAddToCart }) {
  const [filter, setFilter] = useState('Todos')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState(null)
  const catalogRef = useRef(null)

  const activeProducts = products.filter((p) => p.status === 'Activo')
  const filteredProducts = activeProducts.filter((product) => {
    const matchesCategory = filter === 'Todos' || product.category === filter
    const text = `${product.name} ${product.category} ${product.specs}`.toLowerCase()
    return matchesCategory && text.includes(query.trim().toLowerCase())
  })

  const scrollToCatalog = () => {
    catalogRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div>
      {}
      <HeroBanner onExplore={scrollToCatalog} />

      {}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Destacados</span>
              <h2 className="section-title">Lo que encuentras en TechCore</h2>
            </div>
          </div>
          <Carousel />
        </div>
      </section>

      {}
      <section className="section section-soft" ref={catalogRef}>
        <div className="container">
          <div className="toolbar">
            <div>
              <span className="eyebrow">Catálogo</span>
              <h2 className="section-title">Equipos y Accesorios</h2>
              <p className="section-sub">Busca por nombre o características, y filtra los productos disponibles.</p>
            </div>

            <div className="catalog-controls">
              <label className="sr-only" htmlFor="catalog-search">Buscar productos</label>
              <input
                id="catalog-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar productos..."
              />
              <div className="filter-group">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn ${filter === cat ? 'btn-primary' : ''}`}
                    onClick={() => setFilter(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="products-grid">
            {filteredProducts.length === 0 && (
              <p className="empty-state">No hay productos disponibles en esta categoría.</p>
            )}

            {filteredProducts.map((product) => (
              <article key={product.id} className="product-card">
                <div className="product-media">
                  {product.image ? (
                    <img src={product.image} alt={product.name} />
                  ) : (
                    <span>Sin imagen</span>
                  )}
                </div>
                <div className="product-body">
                  <span className="badge">{product.category}</span>
                  <h3>{product.name}</h3>
                  <p className="product-specs">{product.specs}</p>
                  <p className="product-specs">
                    {product.stock > 0 ? `Disponibles: ${product.stock}` : 'Agotado'}
                  </p>
                  <button type="button" className="text-button" onClick={() => setDetail(product)}>
                    Ver detalles
                  </button>
                </div>

                <div className="product-footer">
                  <strong className="product-price">{money(product.price)}</strong>
                  {onAddToCart && (
                    <button type="button" className="btn btn-primary" onClick={() => onAddToCart(product)}>
                      Agregar
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-box product-detail-modal" role="dialog" aria-modal="true" aria-labelledby="product-detail-title" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2 id="product-detail-title">{detail.name}</h2>
              <button type="button" className="btn" onClick={() => setDetail(null)}>Cerrar</button>
            </div>
            {detail.image && <img className="detail-media" src={detail.image} alt={detail.name} />}
            <span className="badge">{detail.category}</span>
            <p>{detail.specs || 'Consulta al equipo TechCore para conocer las especificaciones.'}</p>
            <p><strong>Existencias:</strong> {detail.stock > 0 ? detail.stock : 'Agotado'}</p>
            <div className="line-total">
              <span>Precio</span>
              <strong>{money(detail.price)}</strong>
            </div>
            {onAddToCart && (
              <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => { onAddToCart(detail); setDetail(null) }}>
                Agregar al carrito
              </button>
            )}
          </div>
        </div>
      )}

      {}
      <section className="section">
        <div className="container info-grid">
          <div className="info-card">
            <span className="eyebrow">Garantía</span>
            <h2>Garantía y Soporte</h2>
            <p>
              Todos nuestros equipos incluyen garantía directa de 12 meses y asesoría en
              configuración inicial.
            </p>
          </div>

          <div className="info-card dark">
            <span className="eyebrow">Comunidad</span>
            <h2>Comunidad y Redes</h2>
            <p>Síguenos para conocer nuevos ingresos de hardware:</p>
            <ul className="social-list">
              <li>
                <a href="https://facebook.com" target="_blank" rel="noreferrer" className="social-facebook">
                  <FaFacebook /> Facebook
                </a>
              </li>
              <li>
                <a href="https://github.com" target="_blank" rel="noreferrer">
                  <FaGithub /> GitHub
                </a>
              </li>
              <li>
                <a href="https://discord.com" target="_blank" rel="noreferrer" className="social-discord">
                  <FaDiscord /> Discord
                </a>
              </li>
              <li>
                <a href="https://x.com" target="_blank" rel="noreferrer">
                  <FaXTwitter /> X.com
                </a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
