"""Quick manual check: run one description through every collection and print the top verses.

    python -m backend.tests.smoke_test            (from the repository root, with the venv)
    python -m backend.tests.smoke_test quran      (one collection)
"""
from __future__ import annotations

import sys

from backend.app import INDEXES, find

SAMPLE = (
    "Yesterday I had a dream about sunshine and a ship full of animals like Noah's ark, "
    "feeling hope for a better tomorrow."
)


def main(argv: list[str]) -> None:
    wanted = argv or list(INDEXES)
    for tid in wanted:
        print(f"== {tid}")
        for r in find(tid, SAMPLE):
            print(f"{r['ref']} | {r['score']:.3f} | {r['why']}")
            print(f"   {r['text']}")
        print()


if __name__ == "__main__":
    main(sys.argv[1:])
