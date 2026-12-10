import os
import unittest
from unittest.mock import patch

from mercadopago_service import MercadoPagoError, get_access_token


class MercadoPagoConfigurationTests(unittest.TestCase):
    def test_requires_an_explicit_environment(self):
        with patch.dict(os.environ, {"MERCADOPAGO_ACCESS_TOKEN": "TEST-token"}, clear=True):
            with self.assertRaisesRegex(MercadoPagoError, "MERCADOPAGO_ENVIRONMENT"):
                get_access_token()

    def test_rejects_a_production_token_in_test_mode(self):
        with patch.dict(
            os.environ,
            {
                "MERCADOPAGO_ENVIRONMENT": "test",
                "MERCADOPAGO_ACCESS_TOKEN": "APP_USR-token",
            },
            clear=True,
        ):
            with self.assertRaisesRegex(MercadoPagoError, "no coincide"):
                get_access_token()

    def test_accepts_matching_test_and_production_credentials(self):
        for environment, token in (
            ("test", "TEST-token"),
            ("production", "APP_USR-token"),
        ):
            with self.subTest(environment=environment):
                with patch.dict(
                    os.environ,
                    {
                        "MERCADOPAGO_ENVIRONMENT": environment,
                        "MERCADOPAGO_ACCESS_TOKEN": token,
                    },
                    clear=True,
                ):
                    self.assertEqual(get_access_token(), token)


if __name__ == "__main__":
    unittest.main()
