"""Build the search index for one or all collections.

    python -m backend.prepare                      build whatever is missing
    python -m backend.prepare --tradition gita     only this collection
    python -m backend.prepare --force              rebuild even if present
    python -m backend.prepare --web                also export the browser data

Run from the repository root with the project's virtual environment. The first
run downloads the embedding model (about 90 MB) and embeds roughly 62,000
verses, which takes a few minutes on a laptop CPU.
"""
from __future__ import annotations

import argparse
import sys

from . import index
from .traditions import TRADITIONS


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m backend.prepare", description=__doc__.splitlines()[0])
    parser.add_argument("--tradition", default="all", choices=["all", *TRADITIONS], help="collection to build")
    parser.add_argument("--force", action="store_true", help="rebuild even if the index exists")
    parser.add_argument("--web", action="store_true", help="also export frontend/public/data for the browser demo")
    args = parser.parse_args(argv)

    wanted = list(TRADITIONS) if args.tradition == "all" else [args.tradition]
    for tradition_id in wanted:
        if index.is_built(tradition_id) and not args.force:
            print(f"[{tradition_id}] index present, skipping (use --force to rebuild)")
            continue
        index.build(tradition_id)

    if args.web:
        from . import export_web

        export_web.export(wanted)
    return 0


if __name__ == "__main__":
    sys.exit(main())
