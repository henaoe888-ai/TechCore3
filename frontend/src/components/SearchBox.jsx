export default function SearchBox({ value, onChange, placeholder, total, shown }) {
  return (
    <div className="search-box">
      <div className="search-field">
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {value && (
          <button type="button" className="btn" onClick={() => onChange('')}>
            Limpiar
          </button>
        )}
      </div>
      {value && (
        <small className="search-count">
          {shown} de {total} resultado(s)
        </small>
      )}
    </div>
  )
}
