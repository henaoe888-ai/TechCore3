import { useEffect, useState } from 'react'
import { api } from '../utils/api'

const money = (value) => `$${Number(value).toLocaleString('es-CO')}`
const CHECKOUT_FIELDS = [
  'nombre_cliente',
  'correo_cliente',
  'telefono',
  'direccion',
  'ciudad',
  'departamento',
]

function validateCheckoutField(name, value) {
  const cleanValue = value.trim()
  const limits = {
    nombre_cliente: { min: 2, max: 120, label: 'El nombre completo' },
    correo_cliente: { max: 100, label: 'El correo electrónico' },
    telefono: { max: 30, label: 'El teléfono' },
    direccion: { min: 5, max: 200, label: 'La dirección' },
    ciudad: { min: 2, max: 80, label: 'La ciudad' },
    departamento: { min: 2, max: 80, label: 'El departamento' },
  }
  const rule = limits[name]

  if (!cleanValue) return `${rule.label} es obligatorio.`
  if (rule.min && cleanValue.length < rule.min) {
    return `Ingresa al menos ${rule.min} caracteres.`
  }
  if (cleanValue.length > rule.max) {
    return `No puede superar ${rule.max} caracteres.`
  }
  if (name === 'correo_cliente' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanValue)) {
    return 'Ingresa un correo electrónico válido.'
  }
  if (name === 'telefono') {
    const digits = cleanValue.replace(/\D/g, '')
    if (!/^[0-9+(). -]+$/.test(cleanValue) || digits.length < 7 || digits.length > 15) {
      return 'Ingresa un teléfono válido de 7 a 15 dígitos.'
    }
  }
  return ''
}

function paymentMessage(order) {
  if (order.estado_pago === 'Aprobado') {
    return 'Pedido realizado con éxito. Mercado Pago confirmó el pago.'
  }
  if (order.estado_pago === 'Aprobado - revisar inventario') {
    return 'Mercado Pago confirmó el cobro. Estamos revisando la disponibilidad del pedido.'
  }
  if (order.estado_pago === 'Rechazado' || order.estado_pago === 'Vencido') {
    return 'El pago no se completó. Puedes iniciar un nuevo intento.'
  }
  if (order.estado_pago === 'Reembolsado') {
    return 'Mercado Pago notificó que el pago fue reembolsado.'
  }
  if (order.estado_pago === 'Contracargo') {
    return 'Mercado Pago notificó un contracargo para este pago.'
  }
  if (order.estado_pago === 'Reembolso parcial') {
    return 'Mercado Pago notificó un reembolso parcial. Contacta a soporte para revisar el pedido.'
  }
  return 'Estamos esperando la confirmación de Mercado Pago. El estado se actualizará al recibir su notificación.'
}

function matchesOrderItems(orderItems, cartItems) {
  if (!Array.isArray(orderItems) || orderItems.length !== cartItems.length) return false

  const unmatchedItems = [...orderItems]
  return cartItems.every((cartItem) => {
    const index = unmatchedItems.findIndex((orderItem) =>
      (orderItem.nombre ?? orderItem.name) === cartItem.name
      && (orderItem.precio ?? orderItem.price) === cartItem.price
      && (orderItem.cantidad ?? orderItem.qty) === cartItem.qty
    )
    if (index === -1) return false
    unmatchedItems.splice(index, 1)
    return true
  })
}

function clearReturnOrderParam() {
  const url = new URL(window.location.href)
  url.searchParams.delete('pedido_id')
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
}

export default function Checkout({ currentUser, items, onBack, onOrderCreated, onPurchaseComplete }) {
  const [touched, setTouched] = useState({})
  const [attempted, setAttempted] = useState(false)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [returnOrderId, setReturnOrderId] = useState(
    () => new URLSearchParams(window.location.search).get('pedido_id')
  )
  const [form, setForm] = useState({
    nombre_cliente: `${currentUser.nombre} ${currentUser.apellido}`.trim(),
    correo_cliente: currentUser.email,
    telefono: '',
    direccion: '',
    ciudad: '',
    departamento: '',
  })

  const summaryItems = result?.items || items
  const subtotal = summaryItems.reduce(
    (sum, item) => sum + (item.precio ?? item.price) * (item.cantidad ?? item.qty),
    0
  )
  const additionalCosts = 0
  const fieldErrors = Object.fromEntries(
    CHECKOUT_FIELDS.map((name) => [name, validateCheckoutField(name, form[name])])
  )

  useEffect(() => {
    if (!returnOrderId) return undefined
    let active = true

    const loadReturnedOrder = async () => {
      setBusy(true)
      try {
        let order
        for (let attempt = 0; attempt < 7; attempt += 1) {
          order = await api(`/pedidos/${encodeURIComponent(returnOrderId)}`, { user: currentUser })
          if (!active) return
          setResult(order)
          if (order.estado_pago !== 'Pendiente' || attempt === 6) break
          await new Promise((resolve) => setTimeout(resolve, 2000))
        }
        if (active && order) {
          await onPurchaseComplete(order)
          clearReturnOrderParam()
          setReturnOrderId(null)
        }
      } catch (loadError) {
        if (active) setError(loadError.message)
      } finally {
        if (active) setBusy(false)
      }
    }

    loadReturnedOrder()
    return () => { active = false }
  }, [currentUser, onPurchaseComplete, returnOrderId])

  useEffect(() => {
    if (!result || items.length === 0 || matchesOrderItems(result.items, items)) return

    setResult(null)
    setError('')
    setAttempted(false)
    setTouched({})
    if (returnOrderId) {
      clearReturnOrderParam()
      setReturnOrderId(null)
    }
  }, [items, result, returnOrderId])

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
    setTouched((previous) => ({ ...previous, [name]: true }))
  }

  const blurField = (event) => {
    const { name } = event.target
    setTouched((previous) => ({ ...previous, [name]: true }))
  }

  const renderField = (name, label, options = {}) => {
    const message = attempted || touched[name] ? fieldErrors[name] : ''
    return (
      <label key={name} className="checkout-field" htmlFor={name}>
        {label}
        <input
          id={name}
          name={name}
          type={options.type || 'text'}
          value={form[name]}
          onChange={updateField}
          onBlur={blurField}
          required
          maxLength={options.maxLength}
          pattern={options.pattern}
          title={options.title}
          aria-invalid={Boolean(message)}
          aria-describedby={message ? `${name}-error` : undefined}
        />
        {message && <span id={`${name}-error`} className="checkout-field-error" role="alert">{message}</span>}
      </label>
    )
  }

  const confirmPurchase = async (event) => {
    event.preventDefault()
    setAttempted(true)
    setTouched(Object.fromEntries(CHECKOUT_FIELDS.map((name) => [name, true])))

    if (items.length === 0) return
    if (Object.values(fieldErrors).some(Boolean)) return

    setBusy(true)
    setError('')
    try {
      const checkout = await api('/pedidos/mercadopago', {
        method: 'POST',
        user: currentUser,
        body: {
          ...form,
          items: items.map((item) => ({ producto_id: item.id, cantidad: item.qty })),
        },
      })
      onOrderCreated()
      window.location.assign(checkout.checkout_url)
    } catch (purchaseError) {
      setError(purchaseError.message)
    } finally {
      setBusy(false)
    }
  }

  const refreshPaymentStatus = async () => {
    if (!result) return
    setRefreshing(true)
    setError('')
    try {
      const order = await api(`/pedidos/${result.id}`, { user: currentUser })
      setResult(order)
      await onPurchaseComplete(order)
    } catch (refreshError) {
      setError(refreshError.message)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <section className="section section-soft">
      <div className="container checkout-page">
        <div className="section-head">
          <div>
            <div className="checkout-heading-meta">
              <span className="eyebrow">Finalizar pedido</span>
              <span className="checkout-mode-pill">Pago seguro</span>
            </div>
            <h1 className="section-title">{result ? 'Confirmación de compra' : 'Finalizar compra'}</h1>
            <p className="section-sub">
              Revisa tus datos y el pedido. El pago se completa en el sitio seguro de Mercado Pago.
            </p>
          </div>
          <button type="button" className="btn" onClick={onBack}>Volver a la tienda</button>
        </div>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {result && (
          <div
            className={`alert ${
              ['Rechazado', 'Vencido', 'Error', 'Contracargo'].includes(result.estado_pago)
                ? 'alert-error'
                : result.estado_pago === 'Pendiente'
                  ? 'alert-info'
                  : ['Aprobado', 'Reembolso parcial', 'Reembolsado'].includes(result.estado_pago)
                    ? 'alert-success'
                    : 'alert-info'
            }`}
            role="status"
          >
            <strong>
              {result.estado_pago === 'Aprobado'
                ? '¡Pedido realizado con éxito!'
                : ['Rechazado', 'Vencido', 'Error'].includes(result.estado_pago)
                  ? 'Pago no completado'
                  : result.estado_pago === 'Pendiente'
                    ? 'Pago pendiente de confirmación'
                    : result.estado_pago}
            </strong>
            <p>{paymentMessage(result)}</p>
            <p>Referencia de Mercado Pago: <strong>{result.referencia_pago || '—'}</strong></p>
            {result.estado_pago === 'Pendiente' && (
              <button type="button" className="btn" onClick={refreshPaymentStatus} disabled={refreshing}>
                {refreshing ? 'Consultando...' : 'Consultar estado del pago'}
              </button>
            )}
          </div>
        )}

        <div className="checkout-layout">
          {!result ? (
            returnOrderId && busy ? (
              <div className="checkout-card" role="status">Verificando el estado del pago con Mercado Pago...</div>
            ) : (
              <form className="checkout-card" onSubmit={confirmPurchase} noValidate>
                <h2>Datos del cliente</h2>
                {renderField('nombre_cliente', 'Nombre completo', { maxLength: 120 })}
                {renderField('correo_cliente', 'Correo electrónico', { type: 'email', maxLength: 100 })}
                {renderField('telefono', 'Número de contacto', {
                  type: 'tel',
                  pattern: '[0-9+(). -]{7,30}',
                  title: 'Ingresa un teléfono válido de 7 a 15 dígitos.',
                  maxLength: 30,
                })}
                {renderField('direccion', 'Dirección de entrega', { maxLength: 200 })}
                <div className="checkout-fields">
                  {renderField('ciudad', 'Ciudad', { maxLength: 80 })}
                  {renderField('departamento', 'Departamento', { maxLength: 80 })}
                </div>

                <div className="payment-instructions">
                  <h3>Pago seguro con Mercado Pago</h3>
                  <p>
                    Al continuar, abrirás el checkout de Mercado Pago para elegir un medio de pago
                    disponible y completar la transacción.
                  </p>
                  <p>Total a pagar: <strong>{money(subtotal)}</strong></p>
                </div>

                {items.length === 0 ? (
                  <p className="empty-state">Tu carrito está vacío. Agrega productos antes de finalizar la compra.</p>
                ) : (
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Conectando con Mercado Pago...' : 'Continuar a Mercado Pago'}
                  </button>
                )}
              </form>
            )
          ) : (
            <section className="checkout-card purchase-receipt" aria-labelledby="receipt-title">
              <h2 id="receipt-title">Detalle del pedido #{result.id}</h2>
              <p><strong>Cliente:</strong> {result.nombre_cliente}</p>
              <p><strong>Correo:</strong> {result.correo_cliente}</p>
              <p><strong>Contacto:</strong> {result.telefono}</p>
              <p><strong>Entrega:</strong> {result.direccion}, {result.ciudad}, {result.departamento}</p>
              <p><strong>Método de pago:</strong> {result.metodo_pago}</p>
              <p><strong>Total de la compra:</strong> {money(result.total)}</p>
              <p><strong>Estado del pedido:</strong> {result.estado}</p>
              <p><strong>Estado del pago:</strong> {result.estado_pago}</p>
              <p><strong>Fecha:</strong> {result.fecha}</p>
            </section>
          )}

          <aside className="checkout-card">
            <h2>Resumen de compra</h2>
            {summaryItems.length === 0 ? (
              <p className="empty-state">No hay productos seleccionados.</p>
            ) : (
              <ul className="checkout-items">
                {summaryItems.map((item, index) => {
                  const quantity = item.cantidad ?? item.qty
                  const price = item.precio ?? item.price
                  const name = item.nombre ?? item.name
                  return (
                    <li key={`${name}-${index}`}>
                      <span>{name} × {quantity}</span>
                      <strong>{money(price * quantity)}</strong>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="checkout-total-row">
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>
            <div className="checkout-total-row">
              <span>Costos adicionales</span>
              <strong>{money(result ? 0 : additionalCosts)}</strong>
            </div>
            <div className="checkout-total-row checkout-grand-total">
              <span>Total</span>
              <strong>{money(result?.total ?? subtotal + additionalCosts)}</strong>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
