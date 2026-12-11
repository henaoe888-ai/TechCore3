# TechCore

Aplicación React + Vite con API FastAPI para catálogo, cuentas, pedidos y asistente de clientes.

## Requisitos

- Node.js y npm.
- Python 3.10 o superior.
- Una base de datos configurada mediante `backend/.env`.
- Una API key de Gemini de Google AI Studio.

## Configuración

1. Copia `backend/.env.example` a `backend/.env`.
2. Completa `DATABASE_URL` y configura `GEMINI_API_KEY` con tu clave de Google AI Studio. `GEMINI_MODEL` permite seleccionar el modelo; por defecto se utiliza `gemini-2.5-flash`.
3. Completa los códigos de administrador y empleado y, si utilizas recuperación de contraseña por correo, los datos SMTP.
4. Define `FRONTEND_URL` como la URL del frontend y `CORS_ORIGINS` como los orígenes permitidos por la API, separados por comas.
5. Crea `frontend/.env.local` con:
   ```dotenv
   VITE_API_URL=http://127.0.0.1:8000
   ```
6. No compartas ni subas los archivos `.env`; pueden contener configuración privada.

La API key de Gemini debe permanecer únicamente en el backend. No la agregues a variables que comiencen con `VITE_` ni la escribas en el código del frontend.

## Despliegue en Render

Configura estas variables en los servicios correspondientes:

- Frontend: `VITE_API_URL=https://techcore-backend-1w1a.onrender.com`
- Backend: `CORS_ORIGINS=https://techcore-frontend.onrender.com`
- Backend: `FRONTEND_URL=https://techcore-frontend.onrender.com`

`VITE_API_URL` se incorpora al frontend durante el build, así que vuelve a desplegar el frontend después de cambiarla. El backend debe tener también configurada su base de datos y las demás variables requeridas.

Para el servicio backend en Render, usa `backend` como Root Directory, `pip install -r requirements.txt` como Build Command y `uvicorn main:app --host 0.0.0.0 --port $PORT` como Start Command. Después de actualizar el código, despliega el commit más reciente del branch conectado.

## Ejecución local

En una terminal:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

En otra terminal:

```powershell
cd frontend
npm install
npm run dev
```

Al iniciar, la API crea las tablas que falten y agrega un catálogo de ejemplo solo si no hay productos. El inicio de sesión entrega un token temporal; el chat y los pedidos requieren ese token. El chatbot solo está disponible para clientes.

## Chatbot

El asistente utiliza la API de Gemini desde el backend mediante generateContent. Responde en español, recibe el catálogo activo y los últimos pedidos del cliente autenticado para responder preguntas sobre TechCore. Puede contestar varias preguntas incluidas en un mismo mensaje y conserva el contexto reciente de la conversación.

El frontend organiza las preguntas en una cola para enviarlas de una en una, en el orden en que se escribieron. Mantiene visible la pregunta si ocurre un error y permite seguir escribiendo mientras llega una respuesta. Los tiempos de espera y los errores de autenticación, cuota o conexión muestran mensajes entendibles.

La sección actual, la pestaña de los paneles y el carrito de cliente se conservan al recargar la misma pestaña del navegador. La sesión y el carrito no se trasladan a otras pestañas ni se conservan al cerrar la pestaña.

La lista de pedidos se actualiza al volver a la pestaña y cada 10 segundos mientras la sesión esté activa, así los pedidos eliminados por el administrador también desaparecen del panel del cliente.

## Checkout Pro de Mercado Pago

El checkout crea una order en la API de Mercado Pago y redirige al comprador al entorno seguro de Checkout Pro. El backend calcula precios y totales desde la base de datos, reserva el inventario mientras el pago está pendiente y solo marca el pedido como aprobado al verificar la order con Mercado Pago. Las notificaciones Webhook se validan con la firma secreta; una redirección del navegador por sí sola nunca confirma el pago.

No se requiere una Public Key ni un SDK en el frontend para este flujo. Configura únicamente estas variables **en el backend**:

- `MERCADOPAGO_ACCESS_TOKEN`: token de acceso privado de la aplicación de Mercado Pago. Para pruebas usa el token de prueba y compradores de prueba.
- `MERCADOPAGO_ENVIRONMENT`: obligatorio; usa `test` con un token que empiece por `TEST-`, o `production` con un token que empiece por `APP_USR-`. El backend bloquea el checkout si no coinciden.
- `MERCADOPAGO_WEBHOOK_SECRET`: firma secreta que Mercado Pago genera al configurar Webhooks.
- `FRONTEND_URL`: URL pública de la tienda; se usa para los retornos de Checkout Pro y recuperación de contraseña.

Para desarrollo local, configura `MERCADOPAGO_ENVIRONMENT=test`, agrega un Access Token de prueba (`TEST-...`) y el secreto del Webhook de esa misma aplicación de prueba, y reinicia Uvicorn. Para producción, configura `MERCADOPAGO_ENVIRONMENT=production` junto con sus credenciales de producción. No mezcles el token ni el secreto de Webhook de un entorno con el otro. La Public Key que entrega Mercado Pago no se usa en este flujo.

Para comprobar pagos de prueba, inicia sesión en Checkout Pro con un comprador de prueba creado en Mercado Pago y usa una tarjeta de prueba habilitada para Colombia. No uses una cuenta compradora real ni una tarjeta real: Mercado Pago determina la aprobación de las tarjetas de prueba y no es posible forzar desde la tienda que apruebe cada intento.

En Mercado Pago, registra como URL Webhook:

```text
https://techcore-backend-1w1a.onrender.com/webhooks/mercadopago
```

Activa el evento **Order (Mercado Pago)**. Copia la firma secreta generada a `MERCADOPAGO_WEBHOOK_SECRET`. El endpoint consulta la order en Mercado Pago y verifica su referencia, moneda y total antes de actualizar el pedido. Las orders caducan al cabo de 24 horas; configura la notificación para que se libere el inventario cuando una order se cancele o venza.

En Render configura las variables del backend `MERCADOPAGO_ENVIRONMENT`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `FRONTEND_URL=https://techcore-frontend.onrender.com` y `CORS_ORIGINS=https://techcore-frontend.onrender.com`. Para aceptar tarjetas de prueba, establece `MERCADOPAGO_ENVIRONMENT=test` y usa el token de prueba y el secreto Webhook correspondiente; luego guarda y espera el despliegue. Guarda el token y la firma como secretos del backend; **nunca** los agregues al frontend ni a variables `VITE_`.

Prueba primero en modo de prueba de Mercado Pago. Para cobrar de verdad, completa la habilitación de producción en Mercado Pago y reemplaza el token de prueba y la firma de Webhooks por los de producción. El backend no permite iniciar checkout si faltan el token o la firma.

Los valores y existencias del pedido se calculan en el backend. Al migrar una base de datos existente, las existencias de productos se inicializan en cero: ingresa las cantidades reales desde el panel de administración antes de probar una compra.

Solo el administrador puede eliminar pedidos; el cliente y el personal no tienen una acción para cancelarlos manualmente. Si un pago de Mercado Pago está pendiente, primero se intenta cancelar en Mercado Pago y el pedido se elimina únicamente cuando el proveedor confirma la cancelación; si sigue procesándose, se conserva. Los pagos aprobados no se pueden eliminar sin gestionar primero el reembolso.

## Validación

```powershell
cd frontend
npm run lint
npm run build
```
