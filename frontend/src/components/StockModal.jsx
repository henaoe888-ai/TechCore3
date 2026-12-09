export default function StockModal({ title = 'Producto agotado', message, onClose }) {
  if (!message) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="stock-modal-title"
        aria-describedby="stock-modal-message"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="stock-modal-title">{title}</h2>
          <button type="button" className="btn" onClick={onClose}>Cerrar</button>
        </div>
        <p id="stock-modal-message">{message}</p>
        <button type="button" className="btn btn-primary" onClick={onClose}>Entendido</button>
      </div>
    </div>
  )
}
