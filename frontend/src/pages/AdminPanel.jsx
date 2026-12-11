import { useCallback, useEffect, useState } from 'react'
import SearchBox from '../components/SearchBox'
import FormField from '../components/FormField'
import ConfirmModal from '../components/ConfirmModal'
import useConfirmModal from '../hooks/useConfirmModal'
import useFormValidation from '../hooks/useFormValidation'
import { minText } from '../utils/validators'
import { fileToResizedDataUrl } from '../utils/image'
import { ORDER_STATUSES } from '../data/mockData'
import { api, toOrder, toProduct, toUser } from '../utils/api'
import { matchesQuery } from '../utils/search'
import { useSessionState } from '../utils/usePersistentState'

function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  )
}

const EMPTY_PRODUCT = { name: '', category: 'Laptops', specs: '', price: '', stock: '0', image: '' }

const PRODUCT_VALIDATORS = {
  name: minText('el nombre del equipo', 2),
  price: (value) => {
    const text = String(value ?? '').trim()
    if (!text) return 'Escribe el precio en COP.'
    if (!/^[0-9]+$/.test(text)) return 'Solo números enteros, sin puntos ni comas.'
    if (Number(text) <= 0) return 'El precio debe ser mayor que cero.'
    return ''
  },
  stock: (value) => {
    const text = String(value ?? '').trim()
    if (!text) return 'Escribe la cantidad disponible.'
    if (!/^[0-9]+$/.test(text)) return 'La cantidad debe ser un número entero igual o mayor que cero.'
    return ''
  },
}

const PRODUCT_SANITIZERS = {
  price: (value) => String(value).replace(/\D/g, ''),
  stock: (value) => String(value).replace(/\D/g, ''),
}

const REFUNDED_PAYMENT_STATUSES = ['Reembolso parcial', 'Reembolsado', 'Contracargo']

function isConfirmedSale(order) {
  if (REFUNDED_PAYMENT_STATUSES.includes(order.paymentStatus)) return false
  if (['Aprobado', 'Aprobado - revisar inventario'].includes(order.paymentStatus)) return true
  return order.paymentMethod !== 'Mercado Pago' && order.status === 'Realizado'
}

function SalesReport({ orders }) {
  const sales = orders.filter(isConfirmedSale)
  const saleTotal = (order) => order.total > 0
    ? order.total
    : order.items.reduce((sum, item) => sum + item.price * item.qty, 0)
  const revenue = sales.reduce((sum, order) => sum + saleTotal(order), 0)
  const unitsSold = sales.reduce(
    (sum, order) => sum + order.items.reduce((itemSum, item) => itemSum + item.qty, 0),
    0
  )
  const averageOrder = sales.length ? revenue / sales.length : 0
  const today = new Date()
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - 5 + index, 1)
    return {
      year: date.getFullYear(),
      month: date.getMonth(),
      label: date.toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''),
      revenue: 0,
    }
  })

  const monthlySales = sales.reduce((result, order) => {
    const orderDate = new Date(`${order.date}T00:00:00`)
    if (Number.isNaN(orderDate.getTime())) return result
    const month = result.find(
      (entry) => entry.year === orderDate.getFullYear() && entry.month === orderDate.getMonth()
    )
    if (month) month.revenue += saleTotal(order)
    return result
  }, months)
  const maxMonthlyRevenue = Math.max(...monthlySales.map((month) => month.revenue), 0)
  const bestSellers = new Map()
  sales.forEach((order) => {
    order.items.forEach((item) => {
      bestSellers.set(item.name, (bestSellers.get(item.name) || 0) + item.qty)
    })
  })
  const topProducts = [...bestSellers.entries()]
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5)
  const maxProductQuantity = topProducts[0]?.quantity || 0
  const money = (amount) => `$${Math.round(amount).toLocaleString('es-CO')}`
  const compactMoney = (amount) => {
    if (amount >= 1000000) return `$${(amount / 1000000).toFixed(1)} M`
    if (amount >= 1000) return `$${(amount / 1000).toFixed(0)} mil`
    return money(amount)
  }

  return (
    <section className="sales-report" aria-label="Reporte de ventas">
      <header className="sales-report-heading">
        <div>
          <span className="eyebrow">Analítica de ventas</span>
          <h2>Rendimiento de la tienda</h2>
          <p>Resumen basado en pedidos con pago confirmado o entrega realizada.</p>
        </div>
      </header>

      <div className="stats-grid sales-stats-grid">
        <article className="stat-card sales-stat-card">
          <span>Ingresos confirmados</span>
          <strong>{money(revenue)}</strong>
          <small>Acumulado histórico</small>
        </article>
        <article className="stat-card sales-stat-card">
          <span>Pedidos confirmados</span>
          <strong>{sales.length.toLocaleString('es-CO')}</strong>
          <small>Ventas completadas</small>
        </article>
        <article className="stat-card sales-stat-card">
          <span>Unidades vendidas</span>
          <strong>{unitsSold.toLocaleString('es-CO')}</strong>
          <small>En pedidos confirmados</small>
        </article>
        <article className="stat-card sales-stat-card">
          <span>Ticket promedio</span>
          <strong>{money(averageOrder)}</strong>
          <small>Por pedido confirmado</small>
        </article>
      </div>

      <div className="sales-charts-grid">
        <section className="panel-card sales-chart-card" aria-labelledby="monthly-sales-title">
          <div className="sales-chart-heading">
            <div>
              <h3 id="monthly-sales-title">Ventas por mes</h3>
              <p>Ingresos confirmados en los últimos seis meses</p>
            </div>
            <span className="sales-chart-legend"><i /> Ingresos</span>
          </div>
          <div className="sales-bar-chart" role="img" aria-label="Gráfico de ingresos confirmados por mes">
            {monthlySales.map((month) => {
              const height = maxMonthlyRevenue ? (month.revenue / maxMonthlyRevenue) * 100 : 0
              return (
                <div className="sales-bar-column" key={`${month.year}-${month.month}`}>
                  <span className="sales-bar-value">{compactMoney(month.revenue)}</span>
                  <div className="sales-bar-track">
                    <div
                      className="sales-bar"
                      style={{ height: `${height}%` }}
                      title={`${month.label} ${month.year}: ${money(month.revenue)}`}
                    />
                  </div>
                  <span className="sales-bar-label">{month.label}</span>
                </div>
              )
            })}
          </div>
          {sales.length === 0 && <p className="sales-chart-empty">Aún no hay ventas confirmadas para mostrar.</p>}
        </section>

        <section className="panel-card sales-chart-card" aria-labelledby="best-products-title">
          <div className="sales-chart-heading">
            <div>
              <h3 id="best-products-title">Productos más vendidos</h3>
              <p>Unidades de pedidos confirmados</p>
            </div>
          </div>
          {topProducts.length === 0 ? (
            <p className="sales-chart-empty">Aún no hay productos vendidos.</p>
          ) : (
            <ol className="top-products-list">
              {topProducts.map((product) => (
                <li key={product.name}>
                  <div className="top-product-label">
                    <strong title={product.name}>{product.name}</strong>
                    <span>{product.quantity} un.</span>
                  </div>
                  <div className="top-product-track">
                    <div style={{ width: `${(product.quantity / maxProductQuantity) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  )
}

export default function AdminPanel({ currentUser, products, setProducts, orders, setOrders, onLogout, onGoStore }) {
  const [tab, setTab] = useSessionState('techcore:admin-tab', 'productos')
  const [menuOpen, setMenuOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const [productError, setProductError] = useState('')
  const [savingProduct, setSavingProduct] = useState(false)
  const productForm = useFormValidation(EMPTY_PRODUCT, PRODUCT_VALIDATORS, PRODUCT_SANITIZERS)
  const newProd = productForm.values
  const confirmModal = useConfirmModal()
  const [editingId, setEditingId] = useState(null)
  const [productModalOpen, setProductModalOpen] = useState(false)
  const [detailProduct, setDetailProduct] = useState(null)
  const [detailClient, setDetailClient] = useState(null)
  const [detailOrder, setDetailOrder] = useState(null)
  const [clients, setClients] = useState([])
  const [employees, setEmployees] = useState([])
  const [allUsers, setAllUsers] = useState([])
  const [roleSelections, setRoleSelections] = useState({})
  const [changingRole, setChangingRole] = useState('')
  const [usersError, setUsersError] = useState('')
  const [prodQuery, setProdQuery] = useState('')
  const [orderQuery, setOrderQuery] = useState('')
  const [clientQuery, setClientQuery] = useState('')
  const [employeeQuery, setEmployeeQuery] = useState('')
  const [allUsersQuery, setAllUsersQuery] = useState('')

  const isAdmin = currentUser?.role === 'Administrador'

  const loadUsers = useCallback(async () => {
    try {
      const clientsData = await api('/usuarios', { user: currentUser })
      setClients(clientsData.map(toUser))
      if (isAdmin) {
        const [employeesData, allUsersData] = await Promise.all([
          api('/usuarios/empleados', { user: currentUser }),
          api('/usuarios/todos', { user: currentUser }),
        ])
        setEmployees(employeesData.map(toUser))
        setAllUsers(allUsersData.map(toUser))
      }
      setUsersError('')
    } catch (err) {
      setUsersError(err.message)
    }
  }, [currentUser, isAdmin])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  useEffect(() => {
    if (!productModalOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProductModalOpen(false)
        setEditingId(null)
        productForm.reset(EMPTY_PRODUCT)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [productModalOpen])

  const notify = (text) => {
    setMsg(text)
    setTimeout(() => setMsg(''), 3000)
  }


  const handleImage = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const image = await fileToResizedDataUrl(file)
      productForm.setValue('image', image)
    } catch {
      notify('No se pudo leer la imagen.')
    }
    e.target.value = ''
  }

  const handleSaveProduct = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    if (!productForm.isValid) {
      productForm.touchAll()
      return
    }

    setProductError('')
    setSavingProduct(true)
    try {
      const body = {
        nombre: newProd.name.trim(),
        categoria: newProd.category,
        descripcion: newProd.specs.trim(),
        precio: Number(newProd.price),
        cantidad: Number(newProd.stock),
        imagen: newProd.image,
      }
      const data = await api(editingId ? `/productos/${editingId}` : '/productos', {
        method: editingId ? 'PUT' : 'POST',
        user: currentUser,
        body,
      })
      const product = toProduct(data)
      setProducts((previous) => editingId
        ? previous.map((item) => item.id === product.id ? product : item)
        : [...previous, product])
      notify(editingId ? 'Producto actualizado.' : 'Producto agregado.')
      setEditingId(null)
      productForm.reset(EMPTY_PRODUCT)
      setProductModalOpen(false)
    } catch (error) {
      setProductError(error.message)
    } finally {
      setSavingProduct(false)
    }
  }

  const openNewProductModal = () => {
    setEditingId(null)
    productForm.reset(EMPTY_PRODUCT)
    setProductModalOpen(true)
  }

  const closeProductModal = () => {
    setProductModalOpen(false)
    setEditingId(null)
    productForm.reset(EMPTY_PRODUCT)
  }

  const startEdit = (p) => {
    if (!isAdmin) return
    setEditingId(p.id)
    productForm.reset({
      name: p.name,
      category: p.category,
      specs: p.specs,
      price: String(p.price),
      stock: String(p.stock ?? 0),
      image: p.image || '',
    })
    setProductModalOpen(true)
  }

  const cancelEdit = () => {
    closeProductModal()
  }

  const handleDeleteProduct = (product) => {
    if (!isAdmin) return
    confirmModal.ask({
      title: 'Eliminar producto',
      detail: product.name,
      message: 'El producto se quitará del catálogo y esta acción no se puede deshacer.',
      onConfirm: async () => {
        try {
          await api(`/productos/${product.id}`, { method: 'DELETE', user: currentUser })
          setProducts((prev) => prev.filter((p) => p.id !== product.id))
          notify('Producto eliminado.')
        } catch (error) {
          setProductError(error.message)
        }
      },
    })
  }


  const toggleProductStatus = async (id) => {
    const product = products.find((item) => item.id === id)
    if (!product) return
    try {
      const data = await api(`/productos/${id}/estado`, {
        method: 'PATCH',
        user: currentUser,
        body: { estado: product.status === 'Activo' ? 'Inactivo' : 'Activo' },
      })
      const updated = toProduct(data)
      setProducts((previous) => previous.map((item) => item.id === id ? updated : item))
    } catch (error) {
      setProductError(error.message)
    }
  }


  const isSelf = (u) => u.email?.toLowerCase() === currentUser?.email?.toLowerCase()
  const uid = (u) => `${u.role}-${u.id}`
  const ordersOf = (user) =>
    orders
      .filter((o) => (o.userEmail ? o.userEmail === user.email : user.role === 'Cliente' && o.userId === user.id))
      .sort((a, b) => b.id - a.id)
  const allOrders = [...orders].sort((a, b) => b.id - a.id)
  const buyerOf = (o) => {
    const u = clients.find((x) => (o.userEmail ? x.email === o.userEmail : x.id === o.userId))
    if (u) return { name: `${u.nombre} ${u.apellido}`, email: u.email }
    return {
      name: o.customerName || o.userName || 'Cliente no registrado',
      email: o.customerEmail || o.userEmail || '',
    }
  }
  const orderCode = (o) => `#${String(o.id).slice(-6)}`
  const orderTotal = (o) => o.total > 0 ? o.total : o.items.reduce((sum, i) => sum + i.price * i.qty, 0)

  const filteredProducts = products.filter((p) => matchesQuery(prodQuery, p.name, p.category, p.specs, p.status))
  const filteredOrders = allOrders.filter((o) => {
    const buyer = buyerOf(o)
    return matchesQuery(
      orderQuery,
      orderCode(o),
      buyer.name,
      buyer.email,
      o.date,
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      o.items.map((i) => i.name).join(' ')
    )
  })
  const filteredClients = clients.filter((u) => matchesQuery(clientQuery, u.nombre, u.apellido, u.email, u.status))
  const filteredEmployees = employees.filter((u) => matchesQuery(employeeQuery, u.nombre, u.apellido, u.email, u.status))
  const filteredAllUsers = allUsers.filter((u) =>
    matchesQuery(allUsersQuery, u.nombre, u.apellido, u.email, u.role, u.status)
  )

  const toggleUserStatus = async (user) => {
    if (!isAdmin || isSelf(user)) return
    try {
      await api(`/usuarios/${user.role}/${user.id}/estado`, {
        method: 'PATCH',
        user: currentUser,
        body: { estado: user.status === 'Activo' ? 'Inactivo' : 'Activo' },
      })
      await loadUsers()
    } catch (err) {
      setUsersError(err.message)
    }
  }

  const changeUserRole = async (user) => {
    const nextRole = roleSelections[uid(user)] ?? user.role
    if (!isAdmin || isSelf(user) || nextRole === user.role) return
    setChangingRole(uid(user))
    try {
      await api(`/usuarios/${user.role}/${user.id}/rol`, {
        method: 'PATCH',
        user: currentUser,
        body: { rol: nextRole },
      })
      setRoleSelections((currentSelections) => {
        const updatedSelections = { ...currentSelections }
        delete updatedSelections[uid(user)]
        return updatedSelections
      })
      await loadUsers()
      notify(`Rol de ${user.nombre} actualizado a ${nextRole}.`)
    } catch (err) {
      setUsersError(err.message)
    } finally {
      setChangingRole('')
    }
  }

  const handleDeleteUser = async (user) => {
    if (!isAdmin || isSelf(user)) return
    confirmModal.ask({
      title: `Eliminar ${user.role.toLowerCase()}`,
      detail: `${user.nombre} ${user.apellido}`,
      message: 'Se le notificará que su cuenta fue eliminada y que debe crearla de nuevo.',
      onConfirm: async () => {
        try {
          await api(`/usuarios/${user.role}/${user.id}`, { method: 'DELETE', user: currentUser })
          if (user.role === 'Cliente') {
            setOrders((prev) => prev.filter((o) => (o.userEmail ? o.userEmail !== user.email : o.userId !== user.id)))
          }
          await loadUsers()
          notify('Usuario eliminado. Verá el aviso para volver a crear su cuenta.')
        } catch (err) {
          setUsersError(err.message)
        }
      },
    })
  }


  const setOrderStatus = async (orderId, status) => {
    try {
      const data = await api(`/pedidos/${orderId}/estado`, {
        method: 'PATCH',
        user: currentUser,
        body: { estado: status },
      })
      const updated = toOrder(data)
      setOrders((previous) => previous.map((order) => order.id === orderId ? updated : order))
      notify(`Pedido marcado como "${status}".`)
    } catch (error) {
      setProductError(error.message)
    }
  }

  const handleDeleteOrder = (order) => {
    if (!isAdmin) return
    const mercadoPagoPending = order.paymentMethod === 'Mercado Pago' && order.paymentStatus === 'Pendiente'
    confirmModal.ask({
      title: 'Eliminar pedido',
      detail: `${orderCode(order)} · ${buyerOf(order).name}`,
      message: mercadoPagoPending
        ? 'Se intentará cancelar el pago antes de eliminar el pedido. Si Mercado Pago aún lo está procesando, no se podrá eliminar.'
        : 'El pedido se eliminará permanentemente. Esta acción no se puede deshacer.',
      onConfirm: async () => {
        try {
          await api(`/pedidos/${order.id}`, { method: 'DELETE', user: currentUser })
          setOrders((prev) => prev.filter((item) => item.id !== order.id))
          notify(`Pedido ${orderCode(order)} eliminado correctamente.`)
        } catch (error) {
          setProductError(error.message)
        }
      },
    })
  }

  const clientDetail = detailClient ? clients.find((u) => uid(u) === detailClient) : null
  const orderDetail = detailOrder ? orders.find((o) => o.id === detailOrder) : null

  const menu = isAdmin
    ? [
        { id: 'usuarios', label: 'Usuarios', count: allUsers.length },
        { id: 'productos', label: 'Productos', count: products.length },
        { id: 'pedidos', label: 'Pedidos', count: orders.length },
        { id: 'reportes', label: 'Reporte de ventas' },
        { id: 'clientes', label: 'Clientes', count: clients.length },
        { id: 'empleados', label: 'Empleados', count: employees.length },
      ]
    : [
        { id: 'productos', label: 'Productos', count: products.length },
        { id: 'pedidos', label: 'Pedidos', count: orders.length },
        { id: 'clientes', label: 'Usuarios', count: clients.length },
      ]
  const current = menu.find((m) => m.id === tab) || menu[0]

  useEffect(() => {
    if (!isAdmin && tab === 'reportes') setTab('productos')
  }, [isAdmin, setTab, tab])

  const goTab = (id) => {
    setTab(id)
    setMenuOpen(false)
  }

  const renderAccounts = (rows, emptyText, allowRoleChange = false) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Correo</th>
            <th>Rol</th>
            <th>Cuenta</th>
            {isAdmin && <th>Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={isAdmin ? 5 : 4}>{emptyText}</td>
            </tr>
          )}
          {rows.map((u) => (
            <tr key={uid(u)}>
              <td><strong>{u.nombre} {u.apellido}</strong>{isSelf(u) && <span className="you-tag">Tú</span>}</td>
              <td>{u.email}</td>
              <td>
                {allowRoleChange ? (
                  <div className="account-role-actions">
                    <select
                      value={roleSelections[uid(u)] ?? u.role}
                      disabled={isSelf(u) || changingRole === uid(u)}
                      aria-label={`Rol para ${u.nombre} ${u.apellido}`}
                      onChange={(event) => setRoleSelections((currentSelections) => ({
                        ...currentSelections,
                        [uid(u)]: event.target.value,
                      }))}
                    >
                      <option value="Empleado">Empleado</option>
                      <option value="Administrador">Administrador</option>
                      <option value="Cliente">Cliente</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isSelf(u) || changingRole === uid(u) || (roleSelections[uid(u)] ?? u.role) === u.role}
                      onClick={() => changeUserRole(u)}
                    >
                      {changingRole === uid(u) ? 'Guardando...' : 'Cambiar'}
                    </button>
                  </div>
                ) : u.role}
              </td>
              <td>
                {isAdmin ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={isSelf(u)}
                    title={isSelf(u) ? 'No puedes desactivar tu propia cuenta' : ''}
                    onClick={() => toggleUserStatus(u)}
                  >
                    {u.status}
                  </button>
                ) : (
                  <span className="badge" style={{ margin: 0 }}>{u.status}</span>
                )}
              </td>
              {isAdmin && (
                <td>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isSelf(u)}
                    onClick={() => handleDeleteUser(u)}
                  >
                    Eliminar
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div className="admin-layout">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}

      <aside className={`admin-sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark"><Logo /></span>
          <span>TechCore</span>
        </div>

        <div className="sidebar-user">
          <span className="badge">{currentUser?.role}</span>
          <strong>{currentUser?.nombre} {currentUser?.apellido}</strong>
          <small>{currentUser?.email}</small>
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
              Panel {currentUser?.role === 'Administrador' ? 'administrativo' : 'de empleado'} · Bienvenido, {currentUser?.nombre} {currentUser?.apellido}
            </p>
          </div>
          {tab === 'productos' && isAdmin && (
            <button type="button" className="btn btn-primary" onClick={openNewProductModal}>
              + Agregar producto
            </button>
          )}
        </div>

        {msg && <div className="alert alert-success">{msg}</div>}
        {productError && <div className="alert alert-error">{productError}</div>}
        {usersError && <div className="alert alert-error">{usersError}</div>}

        {tab === 'reportes' && isAdmin && <SalesReport orders={allOrders} />}

        {tab === 'productos' && (
          <div>
            {!isAdmin && (
              <div className="alert alert-success">
                Como empleado puedes ver los detalles de cada producto y marcarlo como Activo o Inactivo.
              </div>
            )}

            <SearchBox
              value={prodQuery}
              onChange={setProdQuery}
              placeholder="Buscar producto por nombre, categoría o estado"
              total={products.length}
              shown={filteredProducts.length}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Existencias</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={4}>No hay productos que coincidan con la búsqueda.</td>
                    </tr>
                  )}
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>{p.stock ?? 0}</td>
                      <td>
                        <button type="button" className="btn" onClick={() => toggleProductStatus(p.id)}>
                          {p.status}
                        </button>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="btn" onClick={() => setDetailProduct(p)}>
                            Ver detalles
                          </button>
                          {isAdmin && (
                            <>
                              <button type="button" className="btn" onClick={() => startEdit(p)}>
                                Editar
                              </button>
                              <button type="button" className="btn btn-danger" onClick={() => handleDeleteProduct(p)}>
                                Eliminar
                              </button>
                            </>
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

        {tab === 'usuarios' && isAdmin && (
          <div>
            <SearchBox
              value={allUsersQuery}
              onChange={setAllUsersQuery}
              placeholder="Buscar usuario por nombre, correo, rol o estado"
              total={allUsers.length}
              shown={filteredAllUsers.length}
            />
            {renderAccounts(
              filteredAllUsers,
              allUsers.length === 0 ? 'No hay usuarios registrados.' : 'No hay usuarios que coincidan con la búsqueda.',
              true
            )}
          </div>
        )}

        {tab === 'pedidos' && (
          <div>
            <SearchBox
              value={orderQuery}
              onChange={setOrderQuery}
              placeholder="Buscar por código, cliente, correo, producto, fecha o estado"
              total={allOrders.length}
              shown={filteredOrders.length}
            />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Fecha</th>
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
                      {allOrders.length === 0 ? 'Aún no hay pedidos realizados.' : 'No hay pedidos que coincidan con la búsqueda.'}
                    </td>
                  </tr>
                )}
                {filteredOrders.map((o) => {
                  const buyer = buyerOf(o)
                  return (
                    <tr key={o.id}>
                      <td><strong>{orderCode(o)}</strong></td>
                      <td>
                        <strong>{buyer.name}</strong>
                        <br />
                        <small>{buyer.email}</small>
                      </td>
                      <td>{o.date}</td>
                      <td>${orderTotal(o).toLocaleString('es-CO')}</td>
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
                          {isAdmin ? (
                            !(
                              o.paymentMethod === 'Mercado Pago'
                              && ['Aprobado', 'Aprobado - revisar inventario', 'Reembolso parcial', 'Reembolsado', 'Contracargo']
                                .includes(o.paymentStatus)
                            ) && (
                              <button type="button" className="btn btn-danger" onClick={() => handleDeleteOrder(o)}>
                                Eliminar
                              </button>
                            )
                          ) : (
                            ORDER_STATUSES
                              .filter((status) => status !== 'Cancelado')
                              .map((s) => (
                              <button
                                key={s}
                                type="button"
                                className={`btn ${o.status === s ? 'btn-primary' : ''}`}
                                onClick={() => setOrderStatus(o.id, s)}
                              >
                                {s}
                              </button>
                              ))
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </div>
        )}

        {tab === 'clientes' && (
          <div>
            <SearchBox
              value={clientQuery}
              onChange={setClientQuery}
              placeholder={`Buscar ${isAdmin ? 'cliente' : 'usuario'} por nombre, correo o estado`}
              total={clients.length}
              shown={filteredClients.length}
            />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{isAdmin ? 'Cliente' : 'Usuario'}</th>
                  <th>Correo</th>
                  <th>Pedidos</th>
                  {isAdmin && <th>Cuenta</th>}
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 5 : 4}>
                      {clients.length === 0 ? 'Aún no hay clientes registrados.' : 'No hay clientes que coincidan con la búsqueda.'}
                    </td>
                  </tr>
                )}
                {filteredClients.map((u) => (
                  <tr key={uid(u)}>
                    <td><strong>{u.nombre} {u.apellido}</strong></td>
                    <td>{u.email}</td>
                    <td>{ordersOf(u).length}</td>
                    {isAdmin && (
                      <td>
                        <button type="button" className="btn" onClick={() => toggleUserStatus(u)}>
                          {u.status}
                        </button>
                      </td>
                    )}
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn" onClick={() => setDetailClient(uid(u))}>
                          Ver detalle de compras
                        </button>
                        {isAdmin && (
                          <button type="button" className="btn btn-danger" onClick={() => handleDeleteUser(u)}>
                            Eliminar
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

        {tab === 'empleados' && isAdmin && (
          <div>
            <SearchBox
              value={employeeQuery}
              onChange={setEmployeeQuery}
              placeholder="Buscar empleado por nombre, correo o estado"
              total={employees.length}
              shown={filteredEmployees.length}
            />
            {renderAccounts(
              filteredEmployees,
              employees.length === 0 ? 'No hay empleados registrados.' : 'No hay empleados que coincidan con la búsqueda.'
            )}
          </div>
        )}

        {detailProduct && (
          <div className="modal-backdrop" onClick={() => setDetailProduct(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2>{detailProduct.name}</h2>
                <button type="button" className="btn" onClick={() => setDetailProduct(null)}>Cerrar</button>
              </div>
              <div className="product-media detail-media">
                {detailProduct.image ? <img src={detailProduct.image} alt={detailProduct.name} /> : <span>Sin imagen</span>}
              </div>
              <span className="badge">{detailProduct.category}</span>
              <p><strong>Descripción:</strong> {detailProduct.specs || 'Sin descripción.'}</p>
              <p><strong>Precio:</strong> ${detailProduct.price.toLocaleString('es-CO')}</p>
              <p><strong>Existencias:</strong> {detailProduct.stock ?? 0}</p>
              <p><strong>Estado:</strong> {detailProduct.status}</p>
            </div>
          </div>
        )}

        {clientDetail && (
          <div className="modal-backdrop" onClick={() => setDetailClient(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2>Compras de {clientDetail.nombre} {clientDetail.apellido}</h2>
                <button type="button" className="btn" onClick={() => setDetailClient(null)}>Cerrar</button>
              </div>

              {ordersOf(clientDetail).length === 0 ? (
                <p className="empty-state">Este cliente aún no tiene compras.</p>
              ) : (
                ordersOf(clientDetail).map((o) => (
                  <div key={o.id} className="order-block">
                    <div className="order-head">
                      <span>{o.date}</span>
                      <span className="badge" style={{ margin: 0 }}>{o.status}</span>
                    </div>
                    <ul className="line-list">
                      {o.items.map((i, idx) => (
                        <li key={idx}>
                          <span>{i.name} × {i.qty}</span>
                          <span>${(i.price * i.qty).toLocaleString('es-CO')}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="line-total">
                      <span>Total</span>
                      <strong>${orderTotal(o).toLocaleString('es-CO')}</strong>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {orderDetail && (
          <div className="modal-backdrop" onClick={() => setDetailOrder(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2>Pedido {orderCode(orderDetail)}</h2>
                <button type="button" className="btn" onClick={() => setDetailOrder(null)}>Cerrar</button>
              </div>
              <p><strong>Cliente:</strong> {buyerOf(orderDetail).name}</p>
              <p><strong>Correo:</strong> {buyerOf(orderDetail).email || '—'}</p>
              <p><strong>Fecha:</strong> {orderDetail.date}</p>
              <p><strong>Estado:</strong> {orderDetail.status}</p>
              <p><strong>Método de pago:</strong> {orderDetail.paymentMethod || '—'}</p>
              <p><strong>Estado del pago:</strong> {orderDetail.paymentStatus || '—'}</p>
              <p><strong>Referencia:</strong> {orderDetail.paymentReference || '—'}</p>
              <p><strong>Contacto:</strong> {orderDetail.phone || '—'}</p>
              {orderDetail.address && (
                <p>
                  <strong>Entrega:</strong> {orderDetail.address}, {orderDetail.city}, {orderDetail.department}
                </p>
              )}
              <ul className="line-list">
                {orderDetail.items.map((i, idx) => (
                  <li key={idx}>
                    <span>{i.name} × {i.qty}</span>
                    <span>${(i.price * i.qty).toLocaleString('es-CO')}</span>
                  </li>
                ))}
              </ul>
              <div className="line-total">
                <span>Total</span>
                <strong>${orderTotal(orderDetail).toLocaleString('es-CO')}</strong>
              </div>
            </div>
          </div>
        )}

        {productModalOpen && isAdmin && (
          <div className="modal-backdrop" onClick={closeProductModal}>
            <section
              className="modal-box product-modal-box"
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-modal-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="product-modal-title">{editingId ? 'Editar producto' : 'Agregar producto'}</h2>
                <button type="button" className="btn" onClick={closeProductModal} aria-label="Cerrar modal">
                  Cerrar
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="product-form" noValidate>
                <FormField
                  label="Nombre del equipo *"
                  id="product-name"
                  type="text"
                  placeholder="Nombre del equipo"
                  maxLength={80}
                  okMessage="Nombre válido."
                  {...productForm.field('name')}
                />
                <FormField as="select" label="Categoría *" id="product-category" {...productForm.field('category')}>
                  <option value="Laptops">Laptops</option>
                  <option value="Escritorio">Escritorio</option>
                  <option value="Accesorios">Accesorios</option>
                </FormField>
                <FormField
                  label="Precio COP *"
                  id="product-price"
                  type="text"
                  inputMode="numeric"
                  placeholder="Precio COP"
                  maxLength={10}
                  okMessage="Precio válido."
                  {...productForm.field('price')}
                />
                <FormField
                  label="Cantidad disponible *"
                  id="product-stock"
                  type="text"
                  inputMode="numeric"
                  placeholder="Unidades disponibles"
                  maxLength={8}
                  okMessage="Cantidad válida."
                  {...productForm.field('stock')}
                />
                <div className="form-group">
                  <label htmlFor="product-image">Imagen del producto</label>
                  <input id="product-image" type="file" accept="image/*" onChange={handleImage} />
                </div>
                <div className="form-group form-wide">
                  <label htmlFor="product-description">Descripción</label>
                  <textarea
                    id="product-description"
                    rows="3"
                    placeholder="Descripción del producto"
                    name="specs"
                    value={newProd.specs}
                    onChange={productForm.field('specs').onChange}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                {newProd.image && (
                  <div className="form-wide image-preview">
                    <img src={newProd.image} alt="Vista previa del producto" />
                    <button type="button" className="btn" onClick={() => productForm.setValue('image', '')}>
                      Quitar imagen
                    </button>
                  </div>
                )}

                <div className="form-wide form-buttons">
                  <button type="button" className="btn" onClick={cancelEdit}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={!productForm.isValid || savingProduct}>
                    {savingProduct ? 'Guardando...' : editingId ? 'Actualizar producto' : 'Agregar producto'}
                  </button>
                </div>
              </form>
            </section>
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
