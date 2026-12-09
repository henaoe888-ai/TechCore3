import { useEffect, useRef, useState } from 'react'
import { api } from '../utils/api'
import Logo from './Logo'

const welcomeMessage = {
  role: 'assistant',
  content: '¡Hola! Soy el asistente de TechCore. Puedo ayudarte con productos, compras y pedidos.',
}

export default function ChatBot({ currentUser }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([welcomeMessage])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const messagesEnd = useRef(null)
  const processing = useRef(false)
  const queue = useRef([])
  const conversation = useRef([])
  const nextId = useRef(1)

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, error])

  if (currentUser?.role !== 'Cliente' || !currentUser.token) return null

  const processQueue = async () => {
    if (processing.current) return

    processing.current = true
    setLoading(true)

    while (queue.current.length > 0) {
      const question = queue.current.shift()

      try {
        const result = await api('/chatbot', {
          method: 'POST',
          user: currentUser,
          body: {
            message: question.content,
            history: conversation.current.slice(-10),
          },
        })

        const reply = result.reply || 'No recibí una respuesta. Intenta nuevamente.'
        conversation.current = [
          ...conversation.current,
          { role: 'user', content: question.content },
          { role: 'assistant', content: reply },
        ].slice(-10)

        setMessages((current) => [
          ...current,
          { role: 'assistant', content: reply, id: `${question.id}-reply` },
        ])
        setError('')
      } catch (requestError) {
        setError(requestError.message || 'No fue posible obtener una respuesta.')
      }
    }

    processing.current = false
    setLoading(false)
  }

  const submitMessage = (event) => {
    event.preventDefault()
    const text = message.trim()
    if (!text) return

    const question = { id: nextId.current++, content: text }
    queue.current.push(question)
    setMessages((current) => [
      ...current,
      { role: 'user', content: text, id: question.id },
    ])
    setMessage('')
    setError('')
    processQueue()
  }

  const resetConversation = () => {
    if (processing.current || queue.current.length > 0) return
    setMessages([welcomeMessage])
    setMessage('')
    setError('')
    conversation.current = []
  }

  return (
    <div className="chatbot">
      {open && (
        <section className="chatbot-window" aria-label="Asistente virtual TechCore">
          <header className="chatbot-header">
            <div>
              <strong>Asistente TechCore</strong>
              <small>Atención para clientes</small>
            </div>
            <div className="chatbot-actions">
              <button
                type="button"
                aria-label="Reiniciar conversación"
                title="Reiniciar conversación"
                disabled={loading}
                onClick={resetConversation}
              >
                ↻
              </button>
              <button type="button" aria-label="Cerrar chat" onClick={() => setOpen(false)}>×</button>
            </div>
          </header>

          <div className="chatbot-messages" aria-live="polite" aria-busy={loading}>
            {messages.map((entry, index) => (
              <p
                key={entry.id || `${entry.role}-${index}`}
                className={`chat-message ${entry.role}`}
              >
                {entry.content}
              </p>
            ))}
            {loading && (
              <p className="chat-typing">
                {queue.current.length > 0
                  ? `Estoy respondiendo. Tienes ${queue.current.length} pregunta(s) en espera…`
                  : 'El asistente está preparando tu respuesta…'}
              </p>
            )}
            {error && (
              <div className="chat-error" role="alert">
                <p>{error}</p>
                <small>Las demás preguntas seguirán procesándose. Puedes volver a enviar esta pregunta.</small>
              </div>
            )}
            <div ref={messagesEnd} />
          </div>

          <form className="chatbot-form" onSubmit={submitMessage}>
            <label className="sr-only" htmlFor="chatbot-message">Escribe tu pregunta</label>
            <input
              id="chatbot-message"
              value={message}
              maxLength={1000}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Escribe una o varias preguntas..."
              autoComplete="off"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!message.trim()}
            >
              Enviar
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="chatbot-toggle"
        aria-label={open ? 'Cerrar asistente virtual' : 'Abrir asistente virtual'}
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <span className="chatbot-toggle-icon" aria-hidden="true">
          {open ? <span className="chatbot-close-icon">×</span> : <Logo size={25} />}
          {!open && <span className="chatbot-toggle-status" />}
        </span>
        <span className="chatbot-toggle-copy" aria-hidden="true">
          <strong>{open ? 'Cerrar asistente' : '¿Necesitas ayuda?'}</strong>
          <small>{open ? 'TechCore' : 'Asistente TechCore'}</small>
        </span>
      </button>
    </div>
  )
}
