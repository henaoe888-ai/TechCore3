import hashlib
import hmac
import logging
import os
import time
import uuid
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)
API_URL = "https://api.mercadopago.com/v1"


class MercadoPagoError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code


def get_access_token() -> str:
    access_token = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "").strip()
    if not access_token:
        raise MercadoPagoError(503, "Mercado Pago no está configurado. Agrega MERCADOPAGO_ACCESS_TOKEN al backend.")

    environment = os.getenv("MERCADOPAGO_ENVIRONMENT", "").strip().lower()
    expected_prefixes = {"test": "TEST-", "production": "APP_USR-"}
    if environment not in expected_prefixes:
        raise MercadoPagoError(
            503,
            "Configura MERCADOPAGO_ENVIRONMENT como 'test' o 'production' en el backend.",
        )
    if not access_token.startswith(("TEST-", "APP_USR-")):
        raise MercadoPagoError(503, "MERCADOPAGO_ACCESS_TOKEN no tiene un formato válido de Mercado Pago.")
    if not access_token.startswith(expected_prefixes[environment]):
        raise MercadoPagoError(
            503,
            f"MERCADOPAGO_ACCESS_TOKEN no coincide con el entorno '{environment}'. "
            "Usa el token del mismo entorno seleccionado.",
        )
    return access_token


def _request(method: str, path: str, payload: dict | None = None, idempotency_key: str | None = None) -> dict:
    access_token = get_access_token()
    headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
    if idempotency_key:
        headers["X-Idempotency-Key"] = idempotency_key

    try:
        with httpx.Client(timeout=20) as client:
            response = client.request(
                method,
                f"{API_URL}{path}",
                headers=headers,
                json=payload,
            )
    except httpx.RequestError as error:
        logger.exception("No se pudo conectar con Mercado Pago.")
        raise MercadoPagoError(502, "No fue posible comunicarse con Mercado Pago.") from error

    if not response.is_success:
        logger.error("Mercado Pago respondió con HTTP %s.", response.status_code)
        if response.status_code == 409:
            detail = "Mercado Pago no permite esta operación en el estado actual del pago."
        elif response.status_code in (401, 403):
            detail = "Mercado Pago rechazó las credenciales o permisos configurados."
        else:
            detail = "Mercado Pago no pudo procesar la operación. Verifica la configuración e inténtalo de nuevo."
        raise MercadoPagoError(response.status_code, detail)

    try:
        result = response.json()
    except ValueError as error:
        raise MercadoPagoError(502, "Mercado Pago devolvió una respuesta inválida.") from error
    if not isinstance(result, dict):
        raise MercadoPagoError(502, "Mercado Pago devolvió una respuesta inválida.")
    return result


def create_checkout_order(order, frontend_url: str) -> dict:
    return_url = f"{frontend_url.rstrip('/')}/?pedido_id={order.id}"
    payload = {
        "type": "online",
        "processing_mode": "manual",
        "capture_mode": "automatic_async",
        "expiration_time": "P1D",
        "external_reference": str(order.id),
        "total_amount": str(order.total),
        "description": f"Pedido TechCore #{order.id}",
        "payer": {"email": order.correo_cliente},
        "items": [
            {
                "external_code": str(item.producto_id or item.id),
                "title": item.nombre,
                "quantity": item.cantidad,
                "unit_price": str(item.precio),
            }
            for item in order.items
        ],
        "config": {
            "online": {
                "success_url": return_url,
                "failure_url": return_url,
                "pending_url": return_url,
                "auto_return": "all",
            },
        },
    }
    return _request(
        "POST",
        "/orders",
        payload,
        idempotency_key=str(uuid.uuid4()),
    )


def get_order(order_id: str) -> dict:
    return _request("GET", f"/orders/{quote(order_id, safe='')}")


def cancel_order(order_id: str) -> dict:
    return _request(
        "POST",
        f"/orders/{quote(order_id, safe='')}/cancel",
        idempotency_key=str(uuid.uuid4()),
    )


def verify_webhook_signature(
    signature: str | None,
    request_id: str | None,
    data_id: str | None,
    secret: str,
) -> bool:
    if not signature or not request_id or not data_id:
        return False

    parts = dict(
        part.strip().split("=", 1)
        for part in signature.split(",")
        if "=" in part
    )
    timestamp = parts.get("ts")
    received_hash = parts.get("v1")
    if not timestamp or not received_hash:
        return False

    try:
        timestamp_ms = int(timestamp)
    except ValueError:
        return False
    if abs(int(time.time() * 1000) - timestamp_ms) > 5 * 60 * 1000:
        return False

    manifest = f"id:{data_id.lower()};request-id:{request_id};ts:{timestamp};"
    expected_hash = hmac.new(
        secret.encode(),
        manifest.encode(),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected_hash, received_hash.lower())
