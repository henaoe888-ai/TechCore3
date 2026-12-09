import { useState } from 'react'
import FormField from '../components/FormField'
import useFormValidation from '../hooks/useFormValidation'
import { email, minText, onlyLetters, personName } from '../utils/validators'

export default function Contact() {
  const [sent, setSent] = useState(false)
  const form = useFormValidation(
    { name: '', email: '', message: '' },
    { name: personName('tu nombre'), email, message: minText('tu mensaje', 10) },
    { name: onlyLetters }
  )

  return (
    <div className="section-box">
      <div className="contact-grid">
        <div className="form-card contact-form">
          <h2>Contacto</h2>
          <p style={{ fontSize: '13px', marginBottom: '16px' }}>
            ¿Necesitas cotizar un computador o accesorio? Escríbenos.
          </p>

          {sent ? (
            <div className="alert alert-success">
              Mensaje enviado correctamente. Te responderemos pronto.
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                if (form.isValid) setSent(true)
                else form.touchAll()
              }}
            >
              <FormField
                label="Nombre"
                id="contact-name"
                type="text"
                maxLength={60}
                placeholder="Tu nombre"
                okMessage="Nombre válido."
                {...form.field('name')}
              />
              <FormField
                label="Correo electrónico"
                id="contact-email"
                type="email"
                placeholder="correo@ejemplo.com"
                okMessage="Correo válido."
                {...form.field('email')}
              />
              <FormField
                as="textarea"
                label="Mensaje"
                id="contact-message"
                rows="4"
                maxLength={500}
                placeholder="Escribe tu consulta aquí..."
                style={{ resize: 'vertical' }}
                okMessage="Mensaje listo para enviar."
                {...form.field('message')}
              />
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!form.isValid}>
                Enviar mensaje
              </button>
            </form>
          )}
        </div>

        <aside className="contact-info">
          <span className="eyebrow">¿Para qué sirve este formulario?</span>
          <h2>Estamos para ayudarte</h2>
          <p>
            Usa este formulario para comunicarte directamente con el equipo de TechCore. Te
            responderemos al correo que indiques.
          </p>

          <h3>Puedes escribirnos para:</h3>
          <ul>
            <li>Cotizar un portátil, un equipo de escritorio o accesorios.</li>
            <li>Pedir asesoría para elegir según tu presupuesto y uso.</li>
            <li>Consultar la garantía o el soporte técnico de un equipo.</li>
            <li>Preguntar por el estado de una compra o por la entrega.</li>
            <li>Enviar sugerencias, dudas o reclamos.</li>
          </ul>
        </aside>
      </div>
    </div>
  )
}
