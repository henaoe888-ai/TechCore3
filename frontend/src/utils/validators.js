const LETTERS = /^[a-zA-ZÁÉÍÓÚáéíóúÑñ\s]+$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const onlyDigits = (value) => value.replace(/\D/g, '')
export const onlyLetters = (value) => value.replace(/[^a-zA-ZÁÉÍÓÚáéíóúÑñ\s]/g, '')

export const personName = (label) => (value = '') => {
  const text = value.trim()
  if (!text) return `Escribe ${label}.`
  if (!LETTERS.test(text)) return 'Solo se permiten letras.'
  if (text.length < 2) return 'Escribe al menos 2 letras.'
  return ''
}

export const email = (value = '') => {
  const text = value.trim()
  if (!text) return 'Escribe tu correo electrónico.'
  if (!EMAIL.test(text)) return 'Falta un correo válido, por ejemplo nombre@correo.com.'
  return ''
}

export const digits = (label, min, max = min) => (value = '') => {
  if (!value) return `Escribe ${label}.`
  if (!/^[0-9]+$/.test(value)) return 'Solo se permiten números.'
  if (value.length < min) return min === max ? `Faltan ${min - value.length} números (deben ser ${min}).` : `Mínimo ${min} números, llevas ${value.length}.`
  if (value.length > max) return `Máximo ${max} números.`
  return ''
}

export const minText = (label, min) => (value = '') => {
  const length = value.trim().length
  if (length === 0) return `Escribe ${label}.`
  if (length < min) return `Faltan ${min - length} caracteres (mínimo ${min}).`
  return ''
}

export const strongPassword = (value = '') => {
  if (!value) return 'Escribe una contraseña.'
  if (value.length < 10) return `Faltan ${10 - value.length} caracteres (mínimo 10).`
  if (!/[A-Z]/.test(value)) return 'Falta una letra mayúscula.'
  if (!/[a-z]/.test(value)) return 'Falta una letra minúscula.'
  if (!/[0-9]/.test(value)) return 'Falta un número.'
  if (!/[^A-Za-z0-9]/.test(value)) return 'Falta un carácter especial (!@#$*).'
  return ''
}

export const passwordWithoutName = (value, values) => {
  const base = strongPassword(value)
  if (base) return base
  const lower = value.toLowerCase()
  const nombre = (values.nombre || '').trim().toLowerCase()
  const apellido = (values.apellido || '').trim().toLowerCase()
  if ((nombre && lower.includes(nombre)) || (apellido && lower.includes(apellido))) {
    return 'No debe contener tu nombre ni tu apellido.'
  }
  return ''
}

export const matches = (otherName) => (value = '', values) => {
  if (!value) return 'Repite la contraseña.'
  if (value !== values[otherName]) return 'Las contraseñas no coinciden.'
  return ''
}
