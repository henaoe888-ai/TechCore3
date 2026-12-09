import os
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import urlencode


def enviar_correo_recuperacion(destinatario: str, token: str) -> None:
    servidor = os.getenv("SMTP_HOST", "smtp.gmail.com")
    puerto = int(os.getenv("SMTP_PORT", "587"))
    usuario = os.getenv("SMTP_USER", "")
    contrasena = os.getenv("SMTP_PASSWORD", "")
    remitente = os.getenv("SMTP_FROM", usuario)
    url_frontend = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    if not usuario or not contrasena or not remitente:
        raise RuntimeError("Configura SMTP_USER, SMTP_PASSWORD y SMTP_FROM para enviar correos.")

    enlace = f"{url_frontend}/recuperar-contrasena?{urlencode({'token': token})}"
    mensaje = EmailMessage()
    mensaje["Subject"] = "Recuperación de contraseña - TechCore"
    mensaje["From"] = remitente
    mensaje["To"] = destinatario
    mensaje.set_content(
        "Recibimos una solicitud para cambiar la contraseña de tu cuenta TechCore.\n\n"
        f"Abre este enlace para crear una contraseña nueva (válido por 30 minutos):\n{enlace}\n\n"
        "Si no solicitaste este cambio, puedes ignorar este mensaje."
    )

    contexto = ssl.create_default_context()
    if puerto == 465:
        with smtplib.SMTP_SSL(servidor, puerto, context=contexto, timeout=15) as smtp:
            smtp.login(usuario, contrasena)
            rechazados = smtp.send_message(mensaje)
    else:
        with smtplib.SMTP(servidor, puerto, timeout=15) as smtp:
            smtp.ehlo()
            smtp.starttls(context=contexto)
            smtp.ehlo()
            smtp.login(usuario, contrasena)
            rechazados = smtp.send_message(mensaje)

    if rechazados:
        raise smtplib.SMTPRecipientsRefused(rechazados)
