export default function FormField({
  label,
  id,
  as: Tag = 'input',
  error,
  valid,
  okMessage,
  children,
  ...rest
}) {
  const fieldId = id || `field-${rest.name}`
  const state = error ? 'error' : valid ? 'ok' : ''
  const message = error || (valid ? okMessage : '')
  const stateClass = state === 'error' ? 'input-error' : state === 'ok' ? 'input-ok' : ''

  return (
    <div className="form-group">
      {label && <label htmlFor={fieldId}>{label}</label>}
      <div className={`field-control ${Tag === 'textarea' ? 'is-textarea' : ''} ${Tag === 'select' ? 'is-select' : ''}`}>
        <Tag
          id={fieldId}
          className={stateClass}
          aria-invalid={Boolean(error)}
          aria-describedby={`${fieldId}-msg`}
          {...rest}
        >
          {children}
        </Tag>
        {Tag !== 'select' && state && (
          <span className={`field-icon ${state}`} aria-hidden="true">
            {state === 'ok' ? '✓' : '!'}
          </span>
        )}
      </div>
      {message && (
        <p id={`${fieldId}-msg`} className={`field-msg ${state}`} role={error ? 'alert' : undefined}>
          {message}
        </p>
      )}
    </div>
  )
}
