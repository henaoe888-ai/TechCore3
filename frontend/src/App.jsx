import { useCallback, useEffect, useRef, useState } from 'react'
import './styles/App.css'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import FloatingWhatsApp from './components/FloatingWhatsApp'
import CartModal from './components/CartModal'
import StockModal from './components/StockModal'
import ChatBot from './components/ChatBot'
import Home from './pages/Home'
import Services from './pages/Services'
import About from './pages/About'
import Contact from './pages/Contact'
import Login from './pages/Login'
import AdminPanel from './pages/AdminPanel'
import ClientPanel from './pages/ClientPanel'
import Checkout from './pages/Checkout'
import usePersistentState from './utils/usePersistentState'
import { initialProducts } from './data/mockData'
import { api, toOrder, toProduct } from './utils/api'

function getSavedUser() {
  try {
    const raw = sessionStorage.getItem('techcore:session')
    return raw ? JSON.parse(raw) : null
  } catch {
    sessionStorage.removeItem('techcore:session')
    return null
  }
}

function getInitialPage() {
  const params = new URLSearchParams(window.location.search)
  const savedUser = getSavedUser()
  const hasResetToken = params.has('token')
  const isRecoverPath = window.location.pathname.replace(/\/+$/, '').endsWith('/recuperar-contrasena')
  if (hasResetToken || isRecoverPath) return 'login'
  if (params.has('pedido_id') && savedUser?.role === 'Cliente') return 'checkout'

  const publicPages = ['inicio', 'servicios', 'nosotros', 'contacto']
  let savedPage = ''
  try {
    savedPage = sessionStorage.getItem('techcore:page') || ''
  } catch {
    return savedUser?.role === 'Cliente' ? 'cliente' : 'inicio'
  }

  if (savedUser?.role === 'Cliente') {
    return ['cliente', 'checkout', ...publicPages].includes(savedPage) ? savedPage : 'cliente'
  }
  if (savedUser?.role === 'Administrador' || savedUser?.role === 'Empleado') {
    return ['admin', ...publicPages].includes(savedPage) ? savedPage : 'admin'
  }
  return ['login', ...publicPages].includes(savedPage) ? savedPage : 'inicio'
}

function getSavedCart(user) {
  if (user?.role !== 'Cliente') return []
  try {
    const saved = JSON.parse(sessionStorage.getItem('techcore:cart') || 'null')
    if (saved?.userId !== user.id || !Array.isArray(saved.items)) return []
    return saved.items.filter((item) =>
      Number.isInteger(item.id) && item.id > 0 && Number.isInteger(item.qty) && item.qty > 0
    )
  } catch {
    sessionStorage.removeItem('techcore:cart')
    return []
  }
}

function App() {
  const [currentPage, setCurrentPage] = useState(getInitialPage)

  const [products, setProducts] = usePersistentState('techcore:products', initialProducts)
  const [orders, setOrders] = useState([])

  const [currentUser, setCurrentUser] = useState(getSavedUser)
  const [cart, setCart] = useState(() => getSavedCart(getSavedUser()))
  const cartRef = useRef(cart)
  const [cartOpen, setCartOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [stockAlert, setStockAlert] = useState(null)

  const isStaff = currentUser?.role === 'Administrador' || currentUser?.role === 'Empleado'
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
  const cartItems = cart
    .map((item) => {
      const p = products.find((prod) => prod.id === item.id)
      return p ? { id: p.id, name: p.name, price: p.price, stock: p.stock ?? 0, qty: item.qty } : null
    })
    .filter(Boolean)

  useEffect(() => {
    if (currentUser) sessionStorage.setItem('techcore:session', JSON.stringify(currentUser))
    else sessionStorage.removeItem('techcore:session')
  }, [currentUser])

  useEffect(() => {
    try {
      sessionStorage.setItem('techcore:page', currentPage)
      if (currentUser?.role === 'Cliente') {
        sessionStorage.setItem('techcore:cart', JSON.stringify({ userId: currentUser.id, items: cart }))
      } else {
        sessionStorage.removeItem('techcore:cart')
      }
    } catch {
      setNotice('No se pudo guardar la página o el carrito de esta sesión.')
    }
  }, [cart, currentPage, currentUser])

  const ownOrders = currentUser
    ? orders.filter((o) => (o.userEmail ? o.userEmail === currentUser.email : o.userId === currentUser.id))
    : []

  useEffect(() => {
    let active = true
    api('/productos')
      .then((data) => {
        if (active) {
          setProducts(data.map(toProduct))
          setCatalogError('')
        }
      })
      .catch((err) => {
        if (active) setCatalogError(err.message)
      })
    return () => { active = false }
  }, [setProducts])

  useEffect(() => {
    if (!currentUser) return undefined

    let active = true
    const refreshOrders = async () => {
      const data = await api('/pedidos', { user: currentUser })
      if (active) setOrders(data.map(toOrder))
    }

    const checkSession = async () => {
      try {
        await api('/sesion', { user: currentUser })
        await refreshOrders()
      } catch (err) {
        if (active) {
          if (err.status === 401) {
            setNotice(err.message)
            setCurrentUser(null)
            cartRef.current = []
            setCart([])
            setCartOpen(false)
            setCurrentPage('login')
          } else {
            setNotice(err.message)
          }
        }
      }
    }

    checkSession()
    const timer = setInterval(checkSession, 10000)
    window.addEventListener('focus', checkSession)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', checkSession)
    }
  }, [currentUser, setOrders])

  const handleLoginSuccess = (user) => {
    setNotice('')
    setCurrentUser(user)
    if (user.role === 'Cliente' && new URLSearchParams(window.location.search).has('pedido_id')) {
      setCurrentPage('checkout')
    } else if (user.role === 'Administrador' || user.role === 'Empleado') {
      setCurrentPage('admin')
    } else {
      setCurrentPage('cliente')
    }
  }

  const handleLogout = () => {
    setCurrentUser(null)
    cartRef.current = []
    setCart([])
    sessionStorage.removeItem('techcore:cart')
    setCartOpen(false)
    setCurrentPage('inicio')
  }

  const updateCart = (updater) => {
    const updatedCart = updater(cartRef.current)
    cartRef.current = updatedCart
    setCart(updatedCart)
  }

  const handleAddToCart = async (product, quantity = 1) => {
    if (!currentUser) {
      setCurrentPage('login')
      return
    }
    try {
      const currentProduct = toProduct(await api(`/productos/${product.id}`))
      setProducts((previous) => previous.map((item) => item.id === currentProduct.id ? currentProduct : item))
      const currentQty = cartRef.current.find((item) => item.id === currentProduct.id)?.qty ?? 0
      const cartTotal = cartRef.current.reduce((sum, item) => sum + item.qty, 0)
      if (cartTotal + quantity > 100) {
        setStockAlert({
          title: 'Límite por pedido',
          message: 'Cada pedido permite hasta 100 unidades en total. Finaliza este pedido para empezar otro.',
        })
        return
      }
      if (currentProduct.stock <= 0) {
        setStockAlert({
          title: 'Producto agotado',
          message: `${currentProduct.name} está agotado y no se puede agregar al carrito.`,
        })
        return
      }
      if (currentQty + quantity > currentProduct.stock) {
        const remaining = Math.max(0, currentProduct.stock - currentQty)
        setStockAlert({
          title: 'Stock insuficiente',
          message: remaining > 0
            ? `Solo quedan ${remaining} unidades disponibles de ${currentProduct.name}.`
            : `Ya agregaste todas las unidades disponibles de ${currentProduct.name}.`,
        })
        return
      }
      updateCart((previous) => {
        const found = previous.find((item) => item.id === currentProduct.id)
        if (found) {
          return previous.map((item) => item.id === currentProduct.id
            ? { ...item, qty: item.qty + quantity }
            : item)
        }
        return [...previous, { id: currentProduct.id, qty: quantity }]
      })
    } catch (error) {
      if (error.status === 404) {
        setStockAlert({ title: 'Producto no disponible', message: 'Este producto ya no está disponible.' })
      } else {
        setNotice(error.message)
      }
    }
  }

  const handleRemoveFromCart = (id) => updateCart((previous) => previous.filter((item) => item.id !== id))

  const handleChangeQty = async (id, delta) => {
    const item = cartRef.current.find((cartItem) => cartItem.id === id)
    if (!item) return
    if (delta < 0) {
      updateCart((previous) => previous
        .map((cartItem) => cartItem.id === id
          ? { ...cartItem, qty: Math.max(0, cartItem.qty + delta) }
          : cartItem)
        .filter((cartItem) => cartItem.qty > 0))
      return
    }
    if (cartRef.current.reduce((sum, cartItem) => sum + cartItem.qty, 0) >= 100) {
      setStockAlert({
        title: 'Límite por pedido',
        message: 'Cada pedido permite hasta 100 unidades en total. Finaliza este pedido para empezar otro.',
      })
      return
    }
    try {
      const currentProduct = toProduct(await api(`/productos/${id}`))
      setProducts((previous) => previous.map((product) => product.id === id ? currentProduct : product))
      if (cartRef.current.reduce((sum, cartItem) => sum + cartItem.qty, 0) >= 100) {
        setStockAlert({
          title: 'Límite por pedido',
          message: 'Cada pedido permite hasta 100 unidades en total. Finaliza este pedido para empezar otro.',
        })
        return
      }
      const currentQty = cartRef.current.find((cartItem) => cartItem.id === id)?.qty ?? 0
      if (currentProduct.stock <= currentQty) {
        setStockAlert({
          title: currentProduct.stock <= 0 ? 'Producto agotado' : 'Stock insuficiente',
          message: currentProduct.stock <= 0
            ? `${currentProduct.name} está agotado.`
            : `Ya agregaste todas las unidades disponibles de ${currentProduct.name}.`,
        })
        return
      }
      updateCart((previous) => previous.map((cartItem) => cartItem.id === id
        ? { ...cartItem, qty: cartItem.qty + 1 }
        : cartItem))
    } catch (error) {
      setNotice(error.message)
    }
  }

  const handleSetQty = async (id, quantity) => {
    const item = cartRef.current.find((cartItem) => cartItem.id === id)
    if (!item || !Number.isInteger(quantity) || quantity < 1) return false
    const otherItemsTotal = cartRef.current
      .filter((cartItem) => cartItem.id !== id)
      .reduce((sum, cartItem) => sum + cartItem.qty, 0)
    if (otherItemsTotal + quantity > 100) {
      setStockAlert({
        title: 'Límite por pedido',
        message: 'Cada pedido permite hasta 100 unidades en total. Finaliza este pedido para empezar otro.',
      })
      return false
    }

    try {
      const currentProduct = toProduct(await api(`/productos/${id}`))
      setProducts((previous) => previous.map((product) => product.id === id ? currentProduct : product))
      const currentOtherItemsTotal = cartRef.current
        .filter((cartItem) => cartItem.id !== id)
        .reduce((sum, cartItem) => sum + cartItem.qty, 0)
      if (currentOtherItemsTotal + quantity > 100) {
        setStockAlert({
          title: 'Límite por pedido',
          message: 'Cada pedido permite hasta 100 unidades en total. Finaliza este pedido para empezar otro.',
        })
        return false
      }
      if (quantity > currentProduct.stock) {
        setStockAlert({
          title: 'Stock insuficiente',
          message: `Solo quedan ${currentProduct.stock} unidades disponibles de ${currentProduct.name}.`,
        })
        return false
      }
      updateCart((previous) => previous.map((cartItem) => cartItem.id === id
        ? { ...cartItem, qty: quantity }
        : cartItem))
      return true
    } catch (error) {
      setNotice(error.message)
      return false
    }
  }

  const handleOrderCreated = () => {
    cartRef.current = []
    setCart([])
    sessionStorage.removeItem('techcore:cart')
  }

  const handlePurchaseComplete = useCallback(async (order) => {
    const mappedOrder = toOrder(order)
    setOrders((previous) => [mappedOrder, ...previous.filter((item) => item.id !== mappedOrder.id)])
    try {
      const productData = await api('/productos')
      setProducts(productData.map(toProduct))
      setCatalogError('')
    } catch (error) {
      setCatalogError(error.message)
    }
  }, [setProducts])

  const handleGoToCheckout = () => {
    if (cartRef.current.reduce((sum, item) => sum + item.qty, 0) > 100) {
      setStockAlert({
        title: 'Límite por pedido',
        message: 'Reduce el carrito a un máximo de 100 unidades antes de continuar.',
      })
      return
    }
    setCartOpen(false)
    setCurrentPage('checkout')
  }

  if (currentPage === 'cliente' && currentUser?.role === 'Cliente') {
    return (
      <>
        {notice && <div className="alert alert-info">{notice}</div>}
        <ClientPanel
          currentUser={currentUser}
          orders={ownOrders}
          cartItems={cartItems}
          onChangeQty={handleChangeQty}
          onRemove={handleRemoveFromCart}
          onCheckout={handleGoToCheckout}
          onUserUpdate={setCurrentUser}
          onLogout={handleLogout}
          onGoStore={() => setCurrentPage('inicio')}
        />
        <StockModal
          title={stockAlert?.title}
          message={stockAlert?.message}
          onClose={() => setStockAlert(null)}
        />
        <ChatBot currentUser={currentUser} />
      </>
    )
  }

  if (currentPage === 'admin' && isStaff) {
    return (
      <AdminPanel
        currentUser={currentUser}
        products={products}
        setProducts={setProducts}
        orders={orders}
        setOrders={setOrders}
        onLogout={handleLogout}
        onGoStore={() => setCurrentPage('inicio')}
      />
    )
  }

  return (
    <>
      <Navbar
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        currentUser={currentUser}
        onLogout={handleLogout}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <main style={{ flexGrow: 1 }}>
        {catalogError && <div className="alert alert-error container">{catalogError}</div>}
        {notice && currentPage !== 'login' && <div className="alert alert-info container">{notice}</div>}
        {currentPage === 'inicio' && <Home products={products} onAddToCart={isStaff ? null : handleAddToCart} />}
        {currentPage === 'checkout' && currentUser?.role === 'Cliente' && (
          <Checkout
            currentUser={currentUser}
            items={cartItems}
            onBack={() => setCurrentPage('inicio')}
            onOrderCreated={handleOrderCreated}
            onPurchaseComplete={handlePurchaseComplete}
          />
        )}
        {currentPage === 'servicios' && <Services onContact={() => setCurrentPage('contacto')} />}
        {currentPage === 'nosotros' && <About />}
        {currentPage === 'contacto' && <Contact />}
        {currentPage === 'login' && (
          <Login notice={notice} onLoginSuccess={handleLoginSuccess} />
        )}
      </main>

      {cartOpen && currentUser && !isStaff && (
        <CartModal
          items={cartItems}
          orders={ownOrders}
          onClose={() => setCartOpen(false)}
          onChangeQty={handleChangeQty}
          onSetQty={handleSetQty}
          onRemove={handleRemoveFromCart}
          onCheckout={handleGoToCheckout}
        />
      )}
      <StockModal
        title={stockAlert?.title}
        message={stockAlert?.message}
        onClose={() => setStockAlert(null)}
      />

      <Footer setCurrentPage={setCurrentPage} />
      <FloatingWhatsApp />
      <ChatBot currentUser={currentUser} />
    </>
  )
}

export default App
