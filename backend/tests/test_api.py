"""Tiny HTTP check against a running backend (start it with `npm run dev` first).

    python backend/tests/test_api.py [http://127.0.0.1:8000]
"""
from __future__ import annotations

import json
import sys
from urllib.request import Request, urlopen

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
SAMPLE = "Yesterday I had a dream about sunshine and a ship full of animals like Noah's ark, feeling hope for a better tomorrow."


def get(path: str):
    with urlopen(BASE + path) as r:
        return json.loads(r.read().decode("utf-8"))


def post(path: str, body: dict):
    data = json.dumps(body).encode("utf-8")
    req = Request(BASE + path, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urlopen(req) as r:
        return json.loads(r.read().decode("utf-8"))


if __name__ == "__main__":
    print("GET /health =>", get("/health"))
    for t in get("/traditions"):
        rec = post(f"/recommend/{t['id']}", {"text": SAMPLE, "k": 3})
        print(f"\nPOST /recommend/{t['id']} => {len(rec['results'])} results")
        for i, r in enumerate(rec["results"], 1):
            print(f"{i}. {r['ref']} | {r['score']:.3f} | {r['why']}")
