import { useState } from 'react'
import FormField from './FormField'
import useFormValidation from '../hooks/useFormValidation'
import { api } from '../utils/api'
import { email as emailRule, matches, strongPassword } from '../utils/validators'

export default function RecoverPassword({ onBack }) {
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('token') || '')
  const form = useFormValidation(
    { email: '', password: '', confirmPassword: '' },
    { email: emailRule, password: strongPassword, confirmPassword: matches('password') }
  )
  const { email, password } = form.values
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [completed, setCompleted] = useState(false)

  const emailValid = !form.errors.email
  const passwordValid = !form.errors.password
  const confirmationValid = !form.errors.confirmPassword

  const clearResetTokenFromUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('token')
    url.pathname = url.pathname.replace(/recuperar-contrasena\/?$/, '') || '/'
    window.history.replaceState({}, '', url.toString())
  }

  const handleBack = () => {
    if (resetToken) clearResetTokenFromUrl()
    onBack()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      if (resetToken) {
        await api('/password/restablecer', {
          method: 'POST',
          body: { token: resetToken, nueva: password },
        })
        clearResetTokenFromUrl()
        setCompleted(true)
      } else {
        const data = await api('/password/solicitar-recuperacion', {
          method: 'POST',
          body: { correo: email.trim() },
        })
        setNotice(data.message)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  if (completed) {
    return (
      <div className="form-card">
        <h2>Contraseña actualizada</h2>
        <div className="alert alert-success">
          Ya puedes iniciar sesión con tu nueva contraseña.
        </div>
        <button type="button" className="btn btn-primary" onClick={handleBack}>
          Volver al inicio de sesión
        </button>
      </div>
    )
  }

  return (
    <div className="form-card">
      <button type="button" className="btn" onClick={handleBack} style={{ marginBottom: '16px' }}>
        ← Regresar al inicio de sesión
      </button>

      <h2>{resetToken ? 'Restablecer contraseña' : 'Recuperar contraseña'}</h2>
      <p style={{ fontSize: '13px', marginBottom: '16px' }}>
        {resetToken
          ? 'Crea una contraseña nueva para tu cuenta TechCore.'
          : 'Escribe tu correo registrado y te enviaremos un enlace de recuperación.'}
      </p>

      {notice && (
        <div className="alert alert-success">
          {notice} Abre el enlace que llegue a tu correo para ver el apartado donde crear tu nueva contraseña.
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit} noValidate>
        {resetToken ? (
          <section className="reset-password-section" aria-labelledby="new-password-title">
            <h3 id="new-password-title">Nueva contraseña</h3>
            <p>Escribe y confirma la contraseña que usarás para iniciar sesión.</p>
            <FormField
              label="Nueva contraseña"
              id="reset-password"
              type="password"
              maxLength={45}
              autoComplete="new-password"
              okMessage="Contraseña segura."
              {...form.field('password')}
              onChange={(event) => {
                form.field('password').onChange(event)
                setError('')
              }}
            />
            <FormField
              label="Confirmar nueva contraseña"
              id="reset-confirm-password"
              type="password"
              maxLength={45}
              autoComplete="new-password"
              okMessage="Las contraseñas coinciden."
              {...form.field('confirmPassword')}
              onChange={(event) => {
                form.field('confirmPassword').onChange(event)
                setError('')
              }}
            />
          </section>
        ) : (
          <FormField
            label="Correo electrónico"
            id="recover-email"
            type="email"
            placeholder="usuario@techcore.com"
            autoComplete="email"
            okMessage="Correo válido."
            {...form.field('email')}
            onChange={(event) => {
              form.field('email').onChange(event)
              setError('')
            }}
          />
        )}

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={loading || (resetToken ? !passwordValid || !confirmationValid : !emailValid)}
        >
          {loading
            ? 'Procesando...'
            : resetToken
              ? 'Guardar nueva contraseña'
              : 'Enviar enlace de recuperación'}
        </button>
      </form>
    </div>
  )
}
