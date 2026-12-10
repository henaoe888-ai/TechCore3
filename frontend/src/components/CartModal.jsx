export default function CartModal({ items, orders, onClose, onChangeQty, onRemove, onCheckout }) {
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const sortedOrders = [...orders].sort((a, b) => b.id - a.id)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Mi carrito</h2>
          <button type="button" className="btn" onClick={onClose}>Cerrar</button>
        </div>

        {items.length === 0 ? (
          <p className="empty-state">Tu carrito está vacío.</p>
        ) : (
          <>
            <ul className="line-list">
              {items.map((i) => (
                <li key={i.id}>
                  <span>
                    <strong>{i.name}</strong> × {i.qty}
                    <small style={{ display: 'block' }}>Disponibles: {i.stock}</small>
                  </span>
                  <span className="line-actions">
                    ${(i.price * i.qty).toLocaleString('es-CO')}
                    <span className="qty-control">
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Quitar una unidad de ${i.name}`}
                        onClick={() => onChangeQty(i.id, -1)}
                      >
                        −
                      </button>
                      <span>{i.qty}</span>
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Agregar una unidad de ${i.name}`}
                        onClick={() => onChangeQty(i.id, 1)}
                      >
                        +
                      </button>
                    </span>
                    <button type="button" className="btn btn-danger" onClick={() => onRemove(i.id)}>
                      Quitar todo
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="line-total">
              <span>Total</span>
              <strong>${total.toLocaleString('es-CO')}</strong>
            </div>
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={onCheckout}>
              Continuar al checkout
            </button>
          </>
        )}

        {sortedOrders.length > 0 && (
          <div style={{ marginTop: '24px' }}>
            <h3>Mis pedidos</h3>
            <ul className="line-list">
              {sortedOrders.map((o) => (
                <li key={o.id}>
                  <span>
                    {o.date} · {o.items.reduce((s, i) => s + i.qty, 0)} artículo(s)
                    <small style={{ display: 'block' }}>
                      {o.paymentMethod || '—'} · {o.paymentStatus || '—'}
                    </small>
                  </span>
                  <span className="badge" style={{ margin: 0 }}>{o.status}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
