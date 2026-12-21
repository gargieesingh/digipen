import unittest
from unittest.mock import patch

from ink import Ink


class TestInk(unittest.TestCase):
    def test_idle_ignores_input(self):
        ink = Ink()
        ink.point(1, 1, True)
        self.assertEqual(ink.strokes, [])

    def test_release_does_not_bridge_strokes(self):
        ink = Ink()
        ink.toggle()
        ink.point(1, 1, True)
        ink.point(2, 2)
        ink.release()
        ink.toggle()
        ink.point(3, 3)
        self.assertEqual(ink.strokes, [[(1, 1), (2, 2)]])

    @patch("ink.monotonic", side_effect=[10, 39, 40])
    def test_timeout_even_when_drawing(self, clock):
        ink = Ink()
        ink.toggle()
        self.assertFalse(ink.expire())
        ink.point(1, 1, True)
        self.assertTrue(ink.expire())
        self.assertIsNone(ink.current)
        self.assertIsNone(ink.deadline)


if __name__ == "__main__":
    unittest.main()
