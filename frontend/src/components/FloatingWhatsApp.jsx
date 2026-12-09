import { FaWhatsapp } from 'react-icons/fa6'

export default function FloatingWhatsApp() {
  return (
    <a
      className="whatsapp-floating"
      href="https://wa.me/573001234567"
      target="_blank"
      rel="noreferrer"
      aria-label="Contactar a TechCore por WhatsApp"
      title="Contactar por WhatsApp"
    >
      <FaWhatsapp aria-hidden="true" />
    </a>
  )
}
