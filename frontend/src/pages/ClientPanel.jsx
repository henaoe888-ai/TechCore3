import { useState } from 'react'
import Logo from '../components/Logo'
import SearchBox from '../components/SearchBox'
import FormField from '../components/FormField'
import ConfirmModal from '../components/ConfirmModal'
import useConfirmModal from '../hooks/useConfirmModal'
import useFormValidation from '../hooks/useFormValidation'
import { matches, onlyLetters, personName, strongPassword } from '../utils/validators'
import { ORDER_STATUSES } from '../data/mockData'
import { api, toUser } from '../utils/api'
import { matchesQuery } from '../utils/search'
import { useSessionState } from '../utils/usePersistentState'

const money = (n) => `$${n.toLocaleString('es-CO')}`
const orderCode = (o) => `#${String(o.id).slice(-6)}`
const orderTotal = (o) => o.total > 0 ? o.total : o.items.reduce((sum, i) => sum + i.price * i.qty, 0)
const orderUnits = (o) => o.items.reduce((sum, i) => sum + i.qty, 0)

function Tracker({ status }) {
  if (status === 'Cancelado') return <p className="alert alert-info">Este pedido fue cancelado.</p>
  const current = ORDER_STATUSES.indexOf(status)
  return (
    <ol className="tracker">
      {ORDER_STATUSES.map((s, idx) => (
        <li key={s} className={idx <= current ? 'done' : ''}>
          <span className="tracker-dot">{idx <= current ? '✓' : idx + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  )
}

export default function ClientPanel({
  currentUser,
  orders,
  cartItems,
  onChangeQty,
  onRemove,
  onCheckout,
  onCancelOrder,
  onUserUpdate,
  onLogout,
  onGoStore,
}) {
  const [tab, setTab] = useSessionState('techcore:client-tab', 'resumen')
  const [menuOpen, setMenuOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [query, setQuery] = useState('')
  const [cartQuery, setCartQuery] = useState('')
  const [detailOrder, setDetailOrder] = useState(null)
  const confirmModal = useConfirmModal()
  const profileForm = useFormValidation(
    { nombre: currentUser.nombre, apellido: currentUser.apellido },
    { nombre: personName('tu nombre'), apellido: personName('tu apellido') },
    { nombre: onlyLetters, apellido: onlyLetters }
  )
  const passwordForm = useFormValidation(
    { actual: '', nueva: '', confirmar: '' },
    {
      actual: (value = '') => {
        if (!value) return 'Escribe tu contraseña actual.'
        if (value.length < 6) return `Faltan ${6 - value.length} caracteres (mínimo 6).`
        return ''
      },
      nueva: strongPassword,
      confirmar: matches('nueva'),
    }
  )
  const [saving, setSaving] = useState(false)

  const notify = (text) => {
    setErrorMsg('')
    setMsg(text)
    setTimeout(() => setMsg(''), 3000)
  }

  const sortedOrders = [...orders].sort((a, b) => b.id - a.id)
  const filteredOrders = sortedOrders.filter((o) =>
    matchesQuery(
      query,
      orderCode(o),
      o.date,
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      o.items.map((i) => i.name).join(' ')
    )
  )
  const filteredCart = cartItems.filter((i) => matchesQuery(cartQuery, i.name))
  const inProgress = sortedOrders.filter((o) => o.status !== 'Entrega').length
  const totalSpent = sortedOrders.reduce((sum, o) => sum + orderTotal(o), 0)
  const cartTotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0)
  const cartUnits = cartItems.reduce((sum, i) => sum + i.qty, 0)
  const lastOrder = sortedOrders[0]
  const orderDetail = detailOrder ? orders.find((o) => o.id === detailOrder) : null

  const menu = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'pedidos', label: 'Mis pedidos', count: orders.length },
    { id: 'carrito', label: 'Mi carrito', count: cartUnits },
    { id: 'perfil', label: 'Mi perfil' },
  ]
  const current = menu.find((m) => m.id === tab)

  const goTab = (id) => {
    setTab(id)
    setMenuOpen(false)
    setErrorMsg('')
  }

  const handleCancel = (o) => {
    confirmModal.ask({
      title: 'Cancelar pedido',
      detail: `Pedido ${orderCode(o)}`,
      message: o.paymentMethod === 'Mercado Pago'
        ? 'Se solicitará a Mercado Pago cancelar el pago. Si sigue pendiente o en proceso, el pedido se conservará en tu historial.'
        : o.status === 'Pendiente' || o.paymentStatus === 'Pendiente'
          ? 'El pedido se marcará como cancelado y se conservará en tu historial porque aún está pendiente.'
          : 'El pedido se cancelará y se eliminará de tu lista.',
      confirmLabel: 'Sí, cancelar pedido',
      cancelLabel: 'Volver',
      onConfirm: async () => {
        const outcome = await onCancelOrder(o.id)
        if (!outcome) return
        setDetailOrder(null)
        notify(outcome.retained
          ? 'Pedido cancelado exitosamente; se conserva en el historial porque estaba pendiente.'
          : 'Pedido cancelado exitosamente y eliminado del historial.')
      },
    })
  }

  const passwordOk = passwordForm.isValid
  const profileOk = profileForm.isValid

  const handleProfile = async (e) => {
    e.preventDefault()
    if (!profileOk) {
      profileForm.touchAll()
      return
    }
    setSaving(true)
    try {
      const data = await api('/perfil', {
        method: 'PUT',
        user: currentUser,
        body: { nombre: profileForm.values.nombre.trim(), apellido: profileForm.values.apellido.trim() },
      })
      onUserUpdate(toUser(data, currentUser.token))
      notify('Datos actualizados.')
    } catch (err) {
      setMsg('')
      setErrorMsg(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handlePassword = async (e) => {
    e.preventDefault()
    if (!passwordOk) {
      passwordForm.touchAll()
      return
    }
    setSaving(true)
    try {
      await api('/perfil/password', {
        method: 'PUT',
        user: currentUser,
        body: { actual: passwordForm.values.actual, nueva: passwordForm.values.nueva },
      })
      passwordForm.reset()
      notify('Contraseña actualizada.')
    } catch (err) {
      setMsg('')
      setErrorMsg(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-layout">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}

      <aside className={`admin-sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark"><Logo /></span>
          <span>TechCore</span>
        </div>

        <div className="sidebar-user">
          <span className="badge">Cliente</span>
          <strong>{currentUser.nombre} {currentUser.apellido}</strong>
          <small>{currentUser.email}</small>
        </div>

        <nav className="sidebar-nav">
          {menu.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`side-link ${tab === m.id ? 'active' : ''}`}
              onClick={() => goTab(m.id)}
            >
              <span>{m.label}</span>
              {m.count !== undefined && <span className="side-count">{m.count}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className="btn btn-primary" onClick={onGoStore}>
            Ir a la tienda
          </button>
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <div className="admin-topbar">
          <button type="button" className="btn" onClick={() => setMenuOpen(true)} aria-label="Abrir menú">
            ☰ Menú
          </button>
          <strong>{current.label}</strong>
        </div>

        <div className="toolbar">
          <div>
            <h2>{current.label}</h2>
            <p style={{ fontSize: '13px' }}>
              Panel del cliente · Bienvenido, {currentUser.nombre} {currentUser.apellido}
            </p>
          </div>
        </div>

        {msg && <div className="alert alert-success">{msg}</div>}
        {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

        {tab === 'resumen' && (
          <div>
            <div className="stats-grid">
              <div className="stat-card">
                <span>Pedidos realizados</span>
                <strong>{orders.length}</strong>
              </div>
              <div className="stat-card">
                <span>Pedidos en curso</span>
                <strong>{inProgress}</strong>
              </div>
              <div className="stat-card">
                <span>Total comprado</span>
                <strong>{money(totalSpent)}</strong>
              </div>
              <div className="stat-card">
                <span>En el carrito</span>
                <strong>{cartUnits}</strong>
              </div>
            </div>

            <div className="panel-card">
              <h3>Último pedido</h3>
              {lastOrder ? (
                <>
                  <p style={{ marginBottom: '14px' }}>
                    <strong>{orderCode(lastOrder)}</strong> · {lastOrder.date} · {orderUnits(lastOrder)} artículo(s) · {money(orderTotal(lastOrder))}
                  </p>
                  <Tracker status={lastOrder.status} />
                  <div className="form-buttons" style={{ marginTop: '14px' }}>
                    <button type="button" className="btn" onClick={() => setDetailOrder(lastOrder.id)}>
                      Ver detalle
                    </button>
                  </div>
                </>
              ) : (
                <p className="empty-state">Aún no has hecho pedidos. Explora el catálogo y haz tu primera compra.</p>
              )}
            </div>

            <div className="form-buttons" style={{ marginTop: '18px' }}>
              <button type="button" className="btn btn-primary" onClick={onGoStore}>Seguir comprando</button>
              <button type="button" className="btn" onClick={() => goTab('carrito')}>Ver mi carrito</button>
            </div>
          </div>
        )}

        {tab === 'pedidos' && (
          <div>
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="Buscar por código, producto, estado o fecha"
              total={orders.length}
              shown={filteredOrders.length}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Fecha</th>
                    <th>Artículos</th>
                    <th>Total</th>
                    <th>Método / pago</th>
                    <th>Estado del pedido</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={7}>
                        {orders.length === 0 ? 'Aún no has hecho pedidos.' : 'No hay pedidos que coincidan con la búsqueda.'}
                      </td>
                    </tr>
                  )}
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{orderCode(o)}</strong></td>
                      <td>{o.date}</td>
                      <td>{orderUnits(o)}</td>
                      <td>{money(orderTotal(o))}</td>
                      <td>
                        {o.paymentMethod || '—'}
                        <br />
                        <small>{o.paymentStatus || '—'}</small>
                      </td>
                      <td><span className="badge" style={{ margin: 0 }}>{o.status}</span></td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="btn" onClick={() => setDetailOrder(o.id)}>
                            Ver detalle
                          </button>
                          {['Realizado', 'Pendiente'].includes(o.status)
                            && (o.paymentMethod !== 'Mercado Pago' || o.paymentStatus === 'Pendiente') && (
                            <button type="button" className="btn btn-danger" onClick={() => handleCancel(o)}>
                              Cancelar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'carrito' && (
          <div>
            {cartItems.length === 0 ? (
              <div className="panel-card">
                <p className="empty-state">Tu carrito está vacío.</p>
                <div className="form-buttons">
                  <button type="button" className="btn btn-primary" onClick={onGoStore}>Ir a la tienda</button>
                </div>
              </div>
            ) : (
              <>
                <SearchBox
                  value={cartQuery}
                  onChange={setCartQuery}
                  placeholder="Buscar producto en el carrito"
                  total={cartItems.length}
                  shown={filteredCart.length}
                />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Precio</th>
                        <th>Cantidad</th>
                        <th>Subtotal</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCart.length === 0 && (
                        <tr>
                          <td colSpan={5}>No hay productos que coincidan con la búsqueda.</td>
                        </tr>
                      )}
                      {filteredCart.map((i) => (
                        <tr key={i.id}>
                          <td><strong>{i.name}</strong><br /><small>Disponibles: {i.stock}</small></td>
                          <td>{money(i.price)}</td>
                          <td>
                            <div className="qty-control">
                              <button type="button" className="btn" onClick={() => onChangeQty(i.id, -1)}>−</button>
                              <span>{i.qty}</span>
                              <button type="button" className="btn" onClick={() => onChangeQty(i.id, 1)}>+</button>
                            </div>
                          </td>
                          <td>{money(i.price * i.qty)}</td>
                          <td>
                            <button type="button" className="btn btn-danger" onClick={() => onRemove(i.id)}>
                              Quitar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="panel-card cart-summary">
                  <div className="line-total">
                    <span>Total ({cartUnits} artículo(s))</span>
                    <strong>{money(cartTotal)}</strong>
                  </div>
                  <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={onCheckout}>
                    Continuar al checkout
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'perfil' && (
          <div className="profile-grid">
            <form className="panel-card" onSubmit={handleProfile} noValidate>
              <h3>Mis datos</h3>
              <FormField label="Nombre" type="text" maxLength={40} okMessage="Nombre válido." {...profileForm.field('nombre')} />
              <FormField label="Apellido" type="text" maxLength={40} okMessage="Apellido válido." {...profileForm.field('apellido')} />
              <div className="form-group">
                <label>Correo electrónico</label>
                <input type="email" value={currentUser.email} disabled />
              </div>
              <button type="submit" className="btn btn-primary" disabled={!profileOk || saving}>
                Guardar cambios
              </button>
            </form>

            <form className="panel-card" onSubmit={handlePassword} noValidate>
              <h3>Cambiar contraseña</h3>
              <FormField
                label="Contraseña actual"
                type="password"
                autoComplete="current-password"
                {...passwordForm.field('actual')}
              />
              <FormField
                label="Nueva contraseña"
                type="password"
                maxLength={45}
                autoComplete="new-password"
                okMessage="Contraseña segura."
                {...passwordForm.field('nueva')}
              />
              <FormField
                label="Confirmar nueva contraseña"
                type="password"
                maxLength={45}
                autoComplete="new-password"
                okMessage="Las contraseñas coinciden."
                {...passwordForm.field('confirmar')}
              />
              <button type="submit" className="btn btn-primary" disabled={!passwordOk || saving}>
                Actualizar contraseña
              </button>
            </form>
          </div>
        )}

        {orderDetail && (
          <div className="modal-backdrop" onClick={() => setDetailOrder(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2>Pedido {orderCode(orderDetail)}</h2>
                <button type="button" className="btn" onClick={() => setDetailOrder(null)}>Cerrar</button>
              </div>
              <p><strong>Fecha:</strong> {orderDetail.date}</p>
              <p><strong>Método de pago:</strong> {orderDetail.paymentMethod || '—'}</p>
              <p><strong>Estado del pago:</strong> {orderDetail.paymentStatus || '—'}</p>
              <p><strong>Referencia:</strong> {orderDetail.paymentReference || '—'}</p>
              {orderDetail.address && (
                <p>
                  <strong>Entrega:</strong> {orderDetail.address}, {orderDetail.city}, {orderDetail.department}
                </p>
              )}
              <Tracker status={orderDetail.status} />
              <ul className="line-list">
                {orderDetail.items.map((i, idx) => (
                  <li key={idx}>
                    <span>{i.name} × {i.qty}</span>
                    <span>{money(i.price * i.qty)}</span>
                  </li>
                ))}
              </ul>
              <div className="line-total">
                <span>Total</span>
                <strong>{money(orderTotal(orderDetail))}</strong>
              </div>
              {['Realizado', 'Pendiente'].includes(orderDetail.status)
                && (orderDetail.paymentMethod !== 'Mercado Pago' || orderDetail.paymentStatus === 'Pendiente') && (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ width: '100%', marginTop: '12px' }}
                  onClick={() => handleCancel(orderDetail)}
                >
                  Cancelar pedido
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        config={confirmModal.config}
        busy={confirmModal.busy}
        onCancel={confirmModal.close}
        onConfirm={confirmModal.confirm}
      />
    </div>
  )
}
