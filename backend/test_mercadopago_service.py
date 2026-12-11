import os
import unittest
from unittest.mock import patch

from mercadopago_service import MercadoPagoError, get_access_token


class MercadoPagoConfigurationTests(unittest.TestCase):
    def test_requires_an_explicit_environment(self):
        with patch.dict(os.environ, {"MERCADOPAGO_ACCESS_TOKEN": "TEST-token"}, clear=True):
            with self.assertRaisesRegex(MercadoPagoError, "MERCADOPAGO_ENVIRONMENT"):
                get_access_token()

    def test_rejects_a_token_with_invalid_format(self):
        with patch.dict(
            os.environ,
            {
                "MERCADOPAGO_ENVIRONMENT": "test",
                "MERCADOPAGO_ACCESS_TOKEN": "token-invalido",
            },
            clear=True,
        ):
            with self.assertRaisesRegex(MercadoPagoError, "formato"):
                get_access_token()

    def test_accepts_credentials_for_the_selected_environment(self):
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

    def test_rejects_credentials_for_a_different_environment(self):
        for environment, token in (
            ("test", "APP_USR-token"),
            ("production", "TEST-token"),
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
                    with self.assertRaisesRegex(MercadoPagoError, "no coincide"):
                        get_access_token()


if __name__ == "__main__":
    unittest.main()