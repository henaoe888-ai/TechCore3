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
4. Define `FRONTEND_URL` como la URL pública del frontend y `CORS_ORIGINS` como el origen permitido por la API.
5. Crea `frontend/.env.local` con:
   ```dotenv
   VITE_API_URL=http://127.0.0.1:8000
   ```
6. No compartas ni subas los archivos `.env`; pueden contener configuración privada.

La API key de Gemini debe permanecer únicamente en el backend. No la agregues a variables que comiencen con `VITE_` ni la escribas en el código del frontend.

## Despliegue en Render

Configura estas variables en los servicios correspondientes:

- Frontend: `VITE_API_URL=https://techcore-backend-dg22.onrender.com`
- Backend: `CORS_ORIGINS=https://techcore-frontend.onrender.com`
- Backend: `FRONTEND_URL=https://techcore-frontend.onrender.com`

`VITE_API_URL` se incorpora al frontend durante el build, así que vuelve a desplegar el frontend después de cambiarla. El backend debe tener también configurada su base de datos y las demás variables requeridas.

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

## Checkout simulado

El checkout ofrece Nequi y Bancolombia como simulaciones de billetera/transferencia, y Efecty y Gana como referencias para pago en efectivo. No usa pasarelas ni APIs bancarias y nunca recibe dinero. Con cualquiera de los cuatro métodos, el cliente ingresa su teléfono de contacto y el monto exacto; el frontend y el backend comparan ese monto con el total calculado desde la base de datos. Para Nequi y Bancolombia, también se debe ingresar exactamente el destino mostrado. Esto solo valida los datos escritos, no verifica una transferencia. Nequi y Bancolombia muestran un resultado aprobado o rechazado simulado; Efecty y Gana registran el pedido como pendiente de pago.

Los logos se sirven desde archivos locales y proceden de los sitios oficiales de [Nequi](https://cdn.prod.website-files.com/6317a229ebf7723658463b4b/6aee37905ce6b499314be3af_Nequi%20logo%201.svg), [Bancolombia](https://www.bancolombia.com/wcm/connect/a67af2d6-c768-4f4f-a33b-fd58074f7ce9/logo-bancolombia-black.svg?MOD=AJPERES), [Efecty](https://www.efecty.com.co/WebApi/uploads/images/logo-efecty.svg) y [Gana](https://www.gana.com.co/assets/assets/images/LogoGanaweb.svg).

Los valores y existencias del pedido se calculan con los datos del backend. Los pedidos aprobados y los pendientes en efectivo descuentan existencias; cancelar o eliminar un pedido reservado las restituye. Al migrar una base de datos existente, las existencias de productos se inicializan en cero: ingresa las cantidades reales desde el panel de administración antes de probar una compra.

## Validación

```powershell
cd frontend
npm run lint
npm run build
```
