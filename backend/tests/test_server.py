import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server import initial_state, normalize_state


class NormalizeStateTests(unittest.TestCase):
    def test_initial_state_has_no_locations(self):
        state = initial_state()
        self.assertNotIn("locations", state)

    def test_normalize_state_consolidates_old_locations(self):
        state = {
            "products": [{"id": "p1", "category": "TIN"}],
            "locations": [
                {"id": "dep", "code": "05", "name": "Depósito", "type": "Depósito"},
                {"id": "other", "code": "TAL-01", "name": "Taller", "type": "Taller"},
            ],
            "openingBalances": [
                {"productId": "p1", "locationId": "dep", "quantity": 5},
                {"productId": "p1", "locationId": "other", "quantity": 3},
            ],
            "movements": [{
                "id": "m1",
                "productId": "p1",
                "type": "Ingreso",
                "quantity": 2,
                "destinationLocationId": "other",
            }],
        }

        normalized = normalize_state(state)

        self.assertNotIn("locations", normalized)
        self.assertEqual(normalized["openingBalances"], [
            {"productId": "p1", "quantity": 8}
        ])
        self.assertEqual(normalized["movements"], [{
            "id": "m1",
            "productId": "p1",
            "type": "Ingreso",
            "quantity": 2,
        }])
        self.assertIn("locations", state)

    def test_normalize_state_rejects_unknown_stock_type(self):
        state = {
            "products": [{"id": "p1", "category": "ACT"}],
            "openingBalances": [],
            "movements": [],
        }

        with self.assertRaisesRegex(ValueError, "formato esperado"):
            normalize_state(state)

    def test_normalize_state_rejects_invalid_paper_measurements(self):
        state = {
            "products": [{
                "id": "p1",
                "category": "PAP",
                "paper": {"gramaje": -1},
            }],
            "openingBalances": [],
            "movements": [],
        }

        with self.assertRaisesRegex(ValueError, "formato esperado"):
            normalize_state(state)

    def test_normalize_state_preserves_ink_lot_tracking(self):
        state = {
            "products": [{
                "id": "p1",
                "category": "TIN",
                "requiresLot": True,
            }],
            "openingBalances": [{
                "productId": "p1",
                "quantity": 5,
                "lot": "LOTE-A",
            }],
            "movements": [{
                "id": "m1",
                "productId": "p1",
                "type": "Ingreso",
                "quantity": 2,
                "lot": "LOTE-A",
            }],
        }

        normalized = normalize_state(state)

        self.assertTrue(normalized["products"][0]["requiresLot"])
        self.assertEqual(normalized["openingBalances"][0]["lot"], "LOTE-A")
        self.assertEqual(normalized["movements"][0]["lot"], "LOTE-A")

    def test_normalize_state_preserves_optional_ink_color(self):
        state = {
            "products": [{
                "id": "p1",
                "category": "TIN",
                "color": "Magenta",
            }],
            "openingBalances": [],
            "movements": [],
        }

        normalized = normalize_state(state)

        self.assertEqual(normalized["products"][0]["color"], "Magenta")


if __name__ == "__main__":
    unittest.main()
