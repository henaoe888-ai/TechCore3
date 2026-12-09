import { useState } from 'react'

export default function useFormValidation(initialValues, validators = {}, sanitizers = {}) {
  const [values, setValues] = useState(initialValues)
  const [touched, setTouched] = useState({})

  const errors = {}
  Object.keys(validators).forEach((name) => {
    const message = validators[name](values[name], values)
    if (message) errors[name] = message
  })
  const isValid = Object.keys(errors).length === 0

  const setValue = (name, raw) => {
    const value = sanitizers[name] ? sanitizers[name](raw) : raw
    setValues((prev) => ({ ...prev, [name]: value }))
    setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }))
  }

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target
    setValue(name, type === 'checkbox' ? checked : value)
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }))
  }

  const touchAll = () => {
    const all = {}
    Object.keys(validators).forEach((name) => {
      all[name] = true
    })
    setTouched(all)
  }

  const reset = (next = initialValues) => {
    setValues(next)
    setTouched({})
  }

  const field = (name) => ({
    name,
    value: values[name],
    onChange: handleChange,
    onBlur: handleBlur,
    error: touched[name] ? errors[name] || '' : '',
    valid: Boolean(touched[name]) && !errors[name],
  })

  return { values, errors, touched, isValid, setValue, touchAll, reset, field }
}
