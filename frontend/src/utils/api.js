const DEFAULT_API_URL = import.meta.env.DEV
  ? 'http://127.0.0.1:8000'
  : 'https://techcore-backend-1w1a.onrender.com'

export const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const toUser = (u, token) => ({
  id: u.id,
  nombre: u.nombre,
  apellido: u.apellido,
  email: u.correo,
  role: u.rol,
  status: u.estado,
  token: u.token || token,
})

export const toProduct = (product) => ({
  id: product.id,
  name: product.nombre,
  category: product.categoria,
  specs: product.descripcion,
  price: product.precio,
  stock: product.cantidad,
  status: product.estado,
  image: product.imagen,
})

export const toOrder = (order) => ({
  id: order.id,
  userId: order.cliente_id,
  date: order.fecha,
  status: order.estado,
  total: order.total,
  paymentMethod: order.metodo_pago,
  paymentStatus: order.estado_pago,
  paymentReference: order.referencia_pago,
  customerName: order.nombre_cliente,
  customerEmail: order.correo_cliente,
  phone: order.telefono,
  address: order.direccion,
  city: order.ciudad,
  department: order.departamento,
  items: order.items.map((item) => ({
    name: item.nombre,
    price: item.precio,
    qty: item.cantidad,
  })),
})

export async function api(path, { method = 'GET', body, user, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (user) {
    if (user.token) headers.Authorization = `Bearer ${user.token}`
  }

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con la API. Revisa la URL del backend, que el servicio esté disponible y que CORS permita este frontend.')
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    const detail = Array.isArray(data?.detail)
      ? data.detail.map((d) => d.msg).join(' | ')
      : data?.detail
    throw new ApiError(res.status, detail || 'Ocurrió un error inesperado')
  }
  return data
}
