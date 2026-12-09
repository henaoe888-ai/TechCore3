import { useState } from 'react'
import { api } from '../utils/api'

const money = (value) => `$${Number(value).toLocaleString('es-CO')}`
const DIGITAL_PAYMENT_METHODS = ['Nequi', 'Bancolombia']
const AMOUNT_REQUIRED_METHODS = [...DIGITAL_PAYMENT_METHODS, 'Efecty', 'Gana']
const CHECKOUT_FIELDS = [
  'nombre_cliente',
  'correo_cliente',
  'telefono',
  'direccion',
  'ciudad',
  'departamento',
]
const PAYMENT_DESTINATIONS = {
  Nequi: '3145598129',
  Bancolombia: '11200542712',
}

const PAYMENT_GROUPS = [
  {
    title: 'Transferencias y billeteras digitales',
    methods: [
      { id: 'Nequi', description: 'Billetera digital', logo: '/img/payments/nequi.svg' },
      { id: 'Bancolombia', description: 'Transferencia bancaria', logo: '/img/payments/bancolombia.svg' },
    ],
  },
  {
    title: 'Pagos en efectivo',
    methods: [
      { id: 'Efecty', description: 'Pago en punto físico', logo: '/img/payments/efecty.svg' },
      { id: 'Gana', description: 'Pago en punto físico', logo: '/img/payments/gana.svg' },
    ],
  },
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

function validateConfirmedAmount(value, total, method) {
  if (!AMOUNT_REQUIRED_METHODS.includes(method)) return ''
  const amount = value.trim()
  if (!amount) return 'Ingresa el valor exacto del pedido.'
  if (!/^\d+$/.test(amount) || !Number.isSafeInteger(Number(amount))) {
    return 'Ingresa un valor entero válido en pesos colombianos.'
  }
  if (Number(amount) !== total) {
    return `El valor debe coincidir con el total: ${money(total)}.`
  }
  return ''
}

function validatePaymentDestination(value, method) {
  if (!DIGITAL_PAYMENT_METHODS.includes(method)) return ''
  if (!value.trim()) return 'Este dato es obligatorio.'
  if (!/^\d+$/.test(value)) return 'Ingresa solo números.'
  if (value !== PAYMENT_DESTINATIONS[method]) {
    return 'Ingresa el destino indicado para TechCore.'
  }
  return ''
}

function paymentMessage(order) {
  if (order.estado_pago === 'Aprobado (simulado)') {
    return 'Pago aprobado. Tu pedido está confirmado.'
  }
  if (order.estado_pago === 'Rechazado (simulado)') {
    return 'El pago fue rechazado. Puedes intentarlo de nuevo.'
  }
  return 'Pedido registrado. Pago pendiente.'
}

function PaymentLogo({ method, logo }) {
  return (
    <span className={`payment-method-brand payment-method-brand-${method.toLowerCase()}`}>
      <img className="payment-method-logo" src={logo} alt={`Logo oficial de ${method}`} />
    </span>
  )
}

export default function Checkout({ currentUser, items, onBack, onPurchaseComplete }) {
  const [paymentMethod, setPaymentMethod] = useState('')
  const [paymentDestination, setPaymentDestination] = useState('')
  const [destinationTouched, setDestinationTouched] = useState(false)
  const [confirmedAmount, setConfirmedAmount] = useState('')
  const [amountTouched, setAmountTouched] = useState(false)
  const [touched, setTouched] = useState({})
  const [attempted, setAttempted] = useState(false)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
  const amountError = validateConfirmedAmount(confirmedAmount, subtotal, paymentMethod)
  const destinationError = validatePaymentDestination(paymentDestination, paymentMethod)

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

    if (items.length === 0 || !paymentMethod) return
    if (Object.values(fieldErrors).some(Boolean) || amountError || destinationError) return

    setBusy(true)
    setError('')
    try {
      const order = await api('/pedidos', {
        method: 'POST',
        user: currentUser,
        body: {
          ...form,
          metodo_pago: paymentMethod,
          monto_confirmado: Number(confirmedAmount),
          ...(DIGITAL_PAYMENT_METHODS.includes(paymentMethod)
            ? { destino_pago: paymentDestination }
            : {}),
          items: items.map((item) => ({ producto_id: item.id, cantidad: item.qty })),
        },
      })
      setResult(order)
      await onPurchaseComplete(order)
    } catch (purchaseError) {
      setError(purchaseError.message)
    } finally {
      setBusy(false)
    }
  }

  const retry = () => {
    setResult(null)
    setPaymentMethod('')
    setPaymentDestination('')
    setDestinationTouched(false)
    setConfirmedAmount('')
    setAmountTouched(false)
    setTouched({})
    setAttempted(false)
  }

  return (
    <section className="section section-soft">
      <div className="container checkout-page">
        <div className="section-head">
          <div>
            <div className="checkout-heading-meta">
              <span className="eyebrow">Finalizar pedido</span>
              <span className="checkout-mode-pill">Entorno de prueba</span>
            </div>
            <h1 className="section-title">{result ? 'Confirmación de compra' : 'Finalizar compra'}</h1>
            <p className="section-sub">
              Revisa los productos, tus datos y el método de pago antes de confirmar.
            </p>
          </div>
          <button type="button" className="btn" onClick={onBack}>Volver a la tienda</button>
        </div>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {result && (
          <div
            className={`alert ${
              result.estado_pago === 'Rechazado (simulado)'
                ? 'alert-error'
                : result.estado_pago === 'Pendiente'
                  ? 'alert-info'
                  : 'alert-success'
            }`}
            role="status"
          >
            <strong>
              {result.estado_pago === 'Aprobado (simulado)'
                ? '¡Compra confirmada!'
                : result.estado_pago === 'Rechazado (simulado)'
                  ? 'Compra no aprobada'
                  : 'Pedido pendiente de pago'}
            </strong>
            <p>{paymentMessage(result)}</p>
            {result.metodo_pago === 'Efecty' || result.metodo_pago === 'Gana' ? (
              <p>
                Referencia: <strong>{result.referencia_pago}</strong> · Valor pendiente: <strong>{money(result.total)}</strong>.
              </p>
            ) : (
              <p>Referencia: <strong>{result.referencia_pago}</strong></p>
            )}
          </div>
        )}

        <div className="checkout-layout">
          {!result ? (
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

              <h2 className="payment-methods-title">Método de pago</h2>
              {PAYMENT_GROUPS.map((group) => (
                <fieldset key={group.title} className="payment-method-group">
                  <legend>{group.title}</legend>
                  <div className="payment-method-grid">
                    {group.methods.map((method) => (
                      <button
                        key={method.id}
                        type="button"
                        className={`payment-method-card ${paymentMethod === method.id ? 'selected' : ''}`}
                        aria-pressed={paymentMethod === method.id}
                        onClick={() => {
                          setPaymentMethod(method.id)
                          setPaymentDestination('')
                          setDestinationTouched(false)
                        }}
                      >
                        <PaymentLogo method={method.id} logo={method.logo} />
                        <span className="payment-method-copy">
                          <strong>{method.id}</strong>
                          <small>{method.description}</small>
                        </span>
                        <span className="payment-method-check" aria-hidden="true">
                          {paymentMethod === method.id ? '✓' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              {attempted && !paymentMethod && (
                <p className="checkout-field-error" role="alert">Selecciona un método de pago.</p>
              )}

              {AMOUNT_REQUIRED_METHODS.includes(paymentMethod) && (
                <div className="payment-instructions">
                  <h3>
                    {DIGITAL_PAYMENT_METHODS.includes(paymentMethod)
                      ? `Pagar con ${paymentMethod}`
                      : `Pago en ${paymentMethod}`}
                  </h3>
                  {DIGITAL_PAYMENT_METHODS.includes(paymentMethod) ? (
                    <>
                      <p>
                        {paymentMethod === 'Nequi'
                          ? 'Celular de destino de TechCore:'
                          : 'Cuenta de ahorros de TechCore:'}{' '}
                        <strong>{PAYMENT_DESTINATIONS[paymentMethod]}</strong>
                      </p>
                      <label className="checkout-field" htmlFor="destino-pago">
                        {paymentMethod === 'Nequi'
                          ? 'Ingresa el celular de destino'
                          : 'Ingresa la cuenta de ahorros'}
                        <input
                          id="destino-pago"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={PAYMENT_DESTINATIONS[paymentMethod].length}
                          value={paymentDestination}
                          onChange={(event) => {
                            setPaymentDestination(event.target.value)
                            setDestinationTouched(true)
                          }}
                          onBlur={() => setDestinationTouched(true)}
                          required
                          aria-invalid={Boolean((attempted || destinationTouched) && destinationError)}
                          aria-describedby={
                            (attempted || destinationTouched) && destinationError
                              ? 'destino-pago-error'
                              : undefined
                          }
                        />
                        {(attempted || destinationTouched) && destinationError && (
                          <span id="destino-pago-error" className="checkout-field-error" role="alert">
                            {destinationError}
                          </span>
                        )}
                      </label>
                    </>
                  ) : (
                    <p>
                      Teléfono de contacto para la referencia: <strong>{form.telefono || 'Ingresa tu número arriba'}</strong>
                    </p>
                  )}
                  <p>
                    Total a pagar: <strong>{money(subtotal)}</strong>
                  </p>
                  <label className="checkout-field" htmlFor="monto-confirmado">
                    Ingresa el monto exacto (COP)
                    <input
                      id="monto-confirmado"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={confirmedAmount}
                      onChange={(event) => {
                        setConfirmedAmount(event.target.value)
                        setAmountTouched(true)
                      }}
                      onBlur={() => setAmountTouched(true)}
                      required
                      aria-invalid={Boolean((attempted || amountTouched) && amountError)}
                      aria-describedby={
                        (attempted || amountTouched) && amountError ? 'monto-confirmado-error' : undefined
                      }
                    />
                    {(attempted || amountTouched) && amountError && (
                      <span id="monto-confirmado-error" className="checkout-field-error" role="alert">
                        {amountError}
                      </span>
                    )}
                  </label>
                </div>
              )}

              {items.length === 0 ? (
                <p className="empty-state">Tu carrito está vacío. Agrega productos antes de finalizar la compra.</p>
              ) : (
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy
                    ? DIGITAL_PAYMENT_METHODS.includes(paymentMethod)
                      ? 'Procesando pago...'
                      : 'Generando referencia...'
                    : DIGITAL_PAYMENT_METHODS.includes(paymentMethod)
                      ? 'Pagar ahora'
                      : ['Efecty', 'Gana'].includes(paymentMethod)
                        ? 'Generar referencia'
                        : 'Confirmar compra'}
                </button>
              )}
            </form>
          ) : (
            <section className="checkout-card purchase-receipt" aria-labelledby="receipt-title">
              <h2 id="receipt-title">Detalle del pedido #{result.id}</h2>
              <p><strong>Cliente:</strong> {result.nombre_cliente}</p>
              <p><strong>Correo:</strong> {result.correo_cliente}</p>
              <p><strong>Contacto:</strong> {result.telefono}</p>
              <p><strong>Entrega:</strong> {result.direccion}, {result.ciudad}, {result.departamento}</p>
              <p><strong>Método de pago:</strong> {result.metodo_pago}</p>
              {DIGITAL_PAYMENT_METHODS.includes(result.metodo_pago) && (
                <p>
                  <strong>Destino seleccionado:</strong> {PAYMENT_DESTINATIONS[result.metodo_pago]}
                </p>
              )}
              <p><strong>Total de la compra:</strong> {money(result.total)}</p>
              <p><strong>Estado del pedido:</strong> {result.estado}</p>
              <p><strong>Estado del pago:</strong> {result.estado_pago.replace(' (simulado)', '')}</p>
              <p><strong>Fecha:</strong> {result.fecha}</p>
              {result.estado_pago === 'Rechazado (simulado)' && (
                <button type="button" className="btn btn-primary" onClick={retry}>Intentar nuevamente</button>
              )}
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
