import { useEffect, useRef } from 'react'

export default function ConfirmModal({ config, busy, onCancel, onConfirm }) {
  const cancelRef = useRef(null)

  useEffect(() => {
    if (!config) return undefined
    cancelRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [config, onCancel])

  if (!config) return null

  const {
    title = 'Eliminar',
    message = 'Esta acción no se puede deshacer.',
    detail,
    confirmLabel = 'Eliminar',
    cancelLabel = 'Cancelar',
  } = config

  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div
        className="confirm-box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-icon" aria-hidden="true">!</div>
        <h2 id="confirm-title">{title}</h2>
        {detail && <p className="confirm-detail">{detail}</p>}
        <p id="confirm-message">{message}</p>
        <div className="confirm-actions">
          <button type="button" className="btn" ref={cancelRef} onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
