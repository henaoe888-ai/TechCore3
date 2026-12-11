import unittest

from pydantic import ValidationError

from usuarios.schemas.schemas import CheckoutIn


def checkout_with_quantities(*quantities):
    return {
        "nombre_cliente": "Cliente de prueba",
        "correo_cliente": "cliente@example.com",
        "telefono": "3001234567",
        "direccion": "Calle 1",
        "ciudad": "Bogota",
        "departamento": "Cundinamarca",
        "items": [
            {"producto_id": index + 1, "cantidad": quantity}
            for index, quantity in enumerate(quantities)
        ],
    }


class CheckoutQuantityLimitTests(unittest.TestCase):
    def test_accepts_exactly_100_units_per_order(self):
        order = CheckoutIn(**checkout_with_quantities(60, 40))

        self.assertEqual(sum(item.cantidad for item in order.items), 100)

    def test_rejects_more_than_100_units_per_order(self):
        with self.assertRaises(ValidationError):
            CheckoutIn(**checkout_with_quantities(60, 41))

    def test_rejects_more_than_100_units_of_one_product(self):
        with self.assertRaises(ValidationError):
            CheckoutIn(**checkout_with_quantities(101))


if __name__ == "__main__":
    unittest.main()
