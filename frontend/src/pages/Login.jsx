import { useState } from 'react'
import FormField from '../components/FormField'
import useFormValidation from '../hooks/useFormValidation'
import { email as emailRule } from '../utils/validators'
import RegisterModal from '../components/RegisterModal'
import RecoverPassword from '../components/RecoverPassword'
import { API_URL } from '../utils/api'

export default function Login({ notice, onLoginSuccess }) {
  const form = useFormValidation(
    { email: '', password: '' },
    {
      email: emailRule,
      password: (value = '') => {
        if (!value) return 'Escribe tu contraseña.'
        if (value.length < 6) return `Faltan ${6 - value.length} caracteres (mínimo 6).`
        return ''
      },
    }
  )
  const { email, password } = form.values
  const [remember, setRemember] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [showRecover, setShowRecover] = useState(
    () =>
      new URLSearchParams(window.location.search).has('token') ||
      window.location.pathname.replace(/\/+$/, '').endsWith('/recuperar-contrasena')
  )
  const [loading, setLoading] = useState(false)
  const [showNotice, setShowNotice] = useState(true)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')

    if (!form.isValid) {
      form.touchAll()
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: email.trim(), password }),
      })
      const data = await res.json()

      if (!res.ok) {
        setErrorMsg(typeof data.detail === 'string' ? data.detail : 'No se pudo iniciar sesión')
        return
      }

      
      onLoginSuccess({
        id: data.id,
        nombre: data.nombre,
        apellido: data.apellido,
        email: data.correo,
        role: data.rol, 
        status: data.estado,
        token: data.token,
      })
    } catch {
      setErrorMsg('No se pudo conectar con la API. Revisa la URL del backend, que el servicio esté disponible y que CORS permita este frontend.')
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = (newUser) => {
    setShowNotice(false)
    form.setValue('email', newUser.email)
    setSuccessMsg('Cuenta creada correctamente. Ya puedes iniciar sesión.')
  }

  if (showRecover) {
    return <RecoverPassword onBack={() => setShowRecover(false)} />
  }

  return (
    <div className="form-card">
      <h2>Iniciar Sesión</h2>
      <p style={{ fontSize: '13px', marginBottom: '16px' }}>
        Ingresa tus credenciales para acceder a TechCore.
      </p>

      {notice && showNotice && <div className="alert alert-error">{notice}</div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}
      {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

      <form onSubmit={handleSubmit} noValidate>
        <FormField
          label="Correo electrónico"
          type="email"
          placeholder="correo@ejemplo.com"
          autoComplete="email"
          okMessage="Correo válido."
          {...form.field('email')}
          onChange={(e) => {
            form.field('email').onChange(e)
            setErrorMsg('')
          }}
        />

        <FormField
          label="Contraseña"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          {...form.field('password')}
          onChange={(e) => {
            form.field('password').onChange(e)
            setErrorMsg('')
          }}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '16px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Recordarme
          </label>
          <button
            type="button"
            className="nav-btn"
            style={{ color: 'var(--accent)', padding: 0 }}
            onClick={() => setShowRecover(true)}
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>

        <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Ingresando...' : 'Iniciar sesión'}
        </button>
      </form>

      <p style={{ textAlign: 'center', fontSize: '13px', marginTop: '16px' }}>
        ¿No tienes cuenta?{' '}
        <button
          type="button"
          className="nav-btn"
          style={{ color: 'var(--accent)', fontWeight: 600, padding: 0 }}
          onClick={() => setIsRegisterOpen(true)}
        >
          Crear una cuenta
        </button>
      </p>

      <RegisterModal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onRegisterSuccess={handleRegister}
      />
    </div>
  )
}