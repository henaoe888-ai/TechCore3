import { useState } from 'react'
import FormField from './FormField'
import useFormValidation from '../hooks/useFormValidation'
import {
  digits,
  email,
  matches,
  minText,
  onlyDigits,
  onlyLetters,
  passwordWithoutName,
  personName,
} from '../utils/validators'
import { API_URL } from '../utils/api'

const INITIAL_FORM = {
  nombre: '',
  apellido: '',
  rol: 'Cliente',
  codigo: '',
  tipoDocumento: 'CC',
  numeroDocumento: '',
  direccion: '',
  telefono: '',
  email: '',
  password: '',
  confirmPassword: '',
  aceptaDatos: false,
}

const SANITIZERS = {
  nombre: onlyLetters,
  apellido: onlyLetters,
  numeroDocumento: onlyDigits,
  telefono: onlyDigits,
  codigo: onlyDigits,
}

export default function RegisterModal({ isOpen, onClose, onRegisterSuccess }) {
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const validators = {
    nombre: personName('tu nombre'),
    apellido: personName('tu apellido'),
    codigo: (value = '', values) => (values.rol === 'Cliente' ? '' : digits('el código', 10)(value)),
    numeroDocumento: digits('tu número de documento', 6, 12),
    direccion: minText('tu dirección', 6),
    telefono: digits('tu teléfono', 7, 10),
    email,
    password: passwordWithoutName,
    confirmPassword: matches('password'),
    aceptaDatos: (value) => (value ? '' : 'Debes aceptar el tratamiento de datos.'),
  }

  const form = useFormValidation(INITIAL_FORM, validators, SANITIZERS)
  const { values } = form

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.isValid) {
      form.touchAll()
      return
    }
    setServerError('')
    setSaving(true)

    try {
      const res = await fetch(`${API_URL}/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: values.nombre.trim(),
          apellido: values.apellido.trim(),
          correo: values.email.trim(),
          password: values.password,
          rol: values.rol,
          codigo: values.rol === 'Cliente' ? null : values.codigo.trim(),
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        const detail = Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg).join(' | ')
          : data.detail
        setServerError(detail || 'No se pudo crear la cuenta.')
        return
      }

      form.reset()
      onRegisterSuccess({
        id: data.id,
        nombre: data.nombre,
        apellido: data.apellido,
        email: data.correo,
        role: data.rol,
        status: data.estado,
      })
      onClose()
    } catch {
      setServerError('No se pudo conectar con la API. Revisa la URL del backend, que el servicio esté disponible y que CORS permita este frontend.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3>Crear cuenta</h3>
          <button type="button" className="btn" onClick={onClose}>✕</button>
        </div>

        {serverError && <div className="alert alert-error">{serverError}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <FormField as="select" label="Tipo de cuenta *" {...form.field('rol')}>
            <option value="Cliente">Cliente</option>
            <option value="Empleado">Empleado</option>
            <option value="Administrador">Administrador</option>
          </FormField>

          {values.rol !== 'Cliente' && (
            <FormField
              label={`Código de ${values.rol.toLowerCase()} *`}
              type="password"
              maxLength={10}
              inputMode="numeric"
              autoComplete="off"
              okMessage="Código completo."
              {...form.field('codigo')}
            />
          )}

          <div className="grid-2">
            <FormField label="Nombre *" type="text" maxLength={40} okMessage="Nombre válido." {...form.field('nombre')} />
            <FormField label="Apellido *" type="text" maxLength={40} okMessage="Apellido válido." {...form.field('apellido')} />

            <FormField as="select" label="Tipo de documento *" {...form.field('tipoDocumento')}>
              <option value="CC">Cédula de Ciudadanía</option>
              <option value="CE">Cédula de Extranjería</option>
              <option value="TI">Tarjeta de Identidad</option>
              <option value="PAS">Pasaporte</option>
            </FormField>

            <FormField
              label="Número de documento *"
              type="text"
              inputMode="numeric"
              maxLength={12}
              okMessage="Documento válido."
              {...form.field('numeroDocumento')}
            />
            <FormField label="Dirección *" type="text" maxLength={80} okMessage="Dirección válida." {...form.field('direccion')} />
            <FormField
              label="Teléfono *"
              type="text"
              inputMode="numeric"
              maxLength={10}
              okMessage="Teléfono válido."
              {...form.field('telefono')}
            />
          </div>

          <FormField
            label="Correo electrónico *"
            type="email"
            autoComplete="email"
            okMessage="Correo válido."
            {...form.field('email')}
          />

          <div className="grid-2">
            <FormField
              label="Contraseña *"
              type="password"
              maxLength={45}
              autoComplete="new-password"
              okMessage="Contraseña segura."
              {...form.field('password')}
            />
            <FormField
              label="Confirmar contraseña *"
              type="password"
              maxLength={45}
              autoComplete="new-password"
              okMessage="Las contraseñas coinciden."
              {...form.field('confirmPassword')}
            />
          </div>

          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
              <input
                type="checkbox"
                name="aceptaDatos"
                checked={values.aceptaDatos}
                onChange={form.field('aceptaDatos').onChange}
                onBlur={form.field('aceptaDatos').onBlur}
                style={{ width: 'auto' }}
              />
              Acepto el tratamiento de datos personales *
            </label>
            {form.field('aceptaDatos').error && <p className="field-msg error">{form.field('aceptaDatos').error}</p>}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={!form.isValid || saving}>
              {saving ? 'Creando...' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
