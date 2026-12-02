"""Regression test against the answers of the five original single-collection apps.

backend/tests/golden.json holds the top-3 verses those apps returned for 13 fixed
descriptions, captured before they were merged into this repository. The merged
backend must return the same verses.

Needs the built indexes (`npm run setup`) and the embedding model; skipped otherwise.
    python -m unittest backend.tests.test_golden
"""
from __future__ import annotations

import json
import os
import unittest
from pathlib import Path

GOLDEN = json.loads((Path(__file__).parent / "golden.json").read_text(encoding="utf-8"))


def _ready() -> bool:
    from backend import index
    from backend.traditions import TRADITIONS

    return all(index.is_built(t) for t in TRADITIONS)


@unittest.skipUnless(_ready(), "indexes not built yet: run `npm run setup` first")
class Golden(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ.setdefault("AUTO_BUILD_EMBEDS", "0")
        from backend import app

        cls.app = app

    def test_same_top_three_as_the_original_apps(self):
        for tid, expected in GOLDEN["traditions"].items():
            for row in expected["results"]:
                query = GOLDEN["queries"][row["q"]]
                with self.subTest(tradition=tid, query=row["q"]):
                    got = self.app.find(tid, query)
                    self.assertEqual(
                        [(r["book"], r["chapter"], r["verse"]) for r in got],
                        [(o["book"], o["chapter"], o["verse"]) for o in row["top"]],
                    )
                    for r, o in zip(got, row["top"]):
                        self.assertAlmostEqual(r["score"], o["score"], places=4)

    def test_short_descriptions_are_refused(self):
        with self.assertRaises(ValueError):
            self.app.find("bible", "too short")

    def test_unknown_collection(self):
        with self.assertRaises(KeyError):
            self.app.find("nope", "a description that is certainly long enough to be searched for verses")


if __name__ == "__main__":
    unittest.main()
