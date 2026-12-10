import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import Mock, patch

import main


def make_order(*, status="Pendiente", payment_status="No aplica", method="Contra entrega"):
    return SimpleNamespace(
        id=1,
        cliente_id=2,
        fecha=date.today(),
        estado=status,
        total=50000,
        metodo_pago=method,
        estado_pago=payment_status,
        referencia_pago="mp-order-1" if method == "Mercado Pago" else None,
        nombre_cliente="Cliente Prueba",
        correo_cliente="cliente@example.com",
        telefono="3001234567",
        direccion="Calle 1",
        ciudad="Bogotá",
        departamento="Cundinamarca",
        stock_descontado=True,
        items=[],
    )


class OrderDeletionTests(unittest.TestCase):
    def setUp(self):
        self.db = Mock()
        self.customer = SimpleNamespace(id=2, rol="Cliente")
        self.admin = SimpleNamespace(id=1, rol="Administrador")

    def test_only_admin_can_delete_orders(self):
        order = make_order()
        with patch.object(main, "buscar", return_value=order):
            with self.assertRaises(main.HTTPException) as error:
                main.eliminar_pedido(1, self.db, self.customer)

        self.assertEqual(error.exception.status_code, 403)
        self.db.delete.assert_not_called()

    def test_orders_cannot_be_manually_canceled_through_status_updates(self):
        employee = SimpleNamespace(id=3, rol="Empleado")
        with self.assertRaises(main.HTTPException) as error:
            main.cambiar_estado_pedido(
                1,
                main.EstadoPedidoIn(estado="Cancelado"),
                self.db,
                employee,
            )

        self.assertEqual(error.exception.status_code, 409)

    def test_admin_can_delete_pending_non_mercado_pago_order(self):
        order = make_order(status="Pendiente")
        with patch.object(main, "buscar", return_value=order):
            result = main.eliminar_pedido(1, self.db, self.admin)

        self.assertNotIn("pedido", result)
        self.assertIn("#1", result["message"])
        self.db.delete.assert_called_once_with(order)

    def test_pending_mercado_pago_order_is_deleted_after_provider_cancellation(self):
        order = make_order(method="Mercado Pago", payment_status="Pendiente")

        def mark_provider_canceled(_db, pending_order, _provider_order):
            pending_order.estado = "Cancelado"
            pending_order.estado_pago = "Rechazado"

        with (
            patch.object(main, "buscar", return_value=order),
            patch.object(main, "cancelar_order_mercadopago"),
            patch.object(main, "obtener_order_mercadopago", return_value={"status": "canceled"}),
            patch.object(main, "_actualizar_pedido_mercadopago", side_effect=mark_provider_canceled),
            patch.object(main, "_restaurar_stock_pedido"),
        ):
            result = main.eliminar_pedido(1, self.db, self.admin)

        self.assertNotIn("pedido", result)
        self.db.delete.assert_called_once_with(order)

    def test_pending_mercado_pago_order_is_preserved_if_provider_is_processing(self):
        order = make_order(method="Mercado Pago", payment_status="Pendiente")
        with (
            patch.object(main, "buscar", return_value=order),
            patch.object(main, "cancelar_order_mercadopago"),
            patch.object(main, "obtener_order_mercadopago", return_value={"status": "in_process"}),
            patch.object(main, "_actualizar_pedido_mercadopago"),
        ):
            with self.assertRaises(main.HTTPException) as error:
                main.eliminar_pedido(1, self.db, self.admin)

        self.assertEqual(error.exception.status_code, 409)
        self.db.delete.assert_not_called()

    def test_paid_mercado_pago_order_cannot_be_deleted(self):
        order = make_order(status="Realizado", payment_status="Aprobado", method="Mercado Pago")
        with patch.object(main, "buscar", return_value=order):
            with self.assertRaises(main.HTTPException) as error:
                main.eliminar_pedido(1, self.db, self.admin)

        self.assertEqual(error.exception.status_code, 409)
        self.db.delete.assert_not_called()


if __name__ == "__main__":
    unittest.main()
