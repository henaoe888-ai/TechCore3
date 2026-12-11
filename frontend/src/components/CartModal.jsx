import { useEffect, useState } from 'react'

function QuantityInput({ item, max, onSetQty }) {
  const [value, setValue] = useState(String(item.qty))

  useEffect(() => {
    setValue(String(item.qty))
  }, [item.qty])

  const commitValue = async () => {
    const quantity = Number(value)
    if (!Number.isInteger(quantity) || quantity < 1) {
      setValue(String(item.qty))
      return
    }
    if (quantity === item.qty) return
    const accepted = await onSetQty(item.id, quantity)
    if (!accepted) setValue(String(item.qty))
  }

  return (
    <input
      className="cart-quantity-input"
      type="number"
      min="1"
      max={max}
      step="1"
      value={value}
      aria-label={`Cantidad de ${item.name}`}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commitValue}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}

export default function CartModal({ items, orders, onClose, onChangeQty, onSetQty, onRemove, onCheckout }) {
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const totalQuantity = items.reduce((sum, item) => sum + item.qty, 0)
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
                      <QuantityInput
                        item={i}
                        max={Math.min(i.stock, 100 - totalQuantity + i.qty)}
                        onSetQty={onSetQty}
                      />
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Agregar una unidad de ${i.name}`}
                        onClick={() => onChangeQty(i.id, 1)}
                        disabled={i.stock <= i.qty || totalQuantity >= 100}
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
            <p className="cart-order-limit">
              {totalQuantity > 100
                ? `Reduce el carrito a 100 unidades o menos para continuar (${totalQuantity} seleccionadas).`
                : `${totalQuantity} de 100 unidades en este pedido. Para comprar más, completa este pedido y crea otro.`}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={onCheckout}
              disabled={totalQuantity > 100}
            >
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
