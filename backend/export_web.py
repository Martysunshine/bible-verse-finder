"""Export the search index in a compact form for the browser-only demo.

    python -m backend.export_web

Per collection, under frontend/public/data/<id>/ (git-ignored, generated):
    emb.<hash>.i8.bin    the vectors as raw int8, row-major, no header
    meta.<hash>.json     the verses as columns (ref, text, title, layers)
and one frontend/public/data/manifest.json describing all collections.

int8 keeps each vector component as round(value * scale), with one scale per
collection, so the browser computes   dot(int8_row, query) / scale   and gets
the cosine similarity to about three decimals. File names carry a content
hash, so browsers can cache them forever and only re-download what changed.
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import numpy as np

from . import index
from .traditions import ROOT, TRADITIONS, get

OUT_DIR = ROOT / "frontend" / "public" / "data"


def _sha8(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:8]


def _dictionary(values: list[str]) -> dict:
    """Store a repetitive column once: the distinct values plus an index per row."""
    distinct: list[str] = []
    seen: dict[str, int] = {}
    idx: list[int] = []
    for v in values:
        if v not in seen:
            seen[v] = len(distinct)
            distinct.append(v)
        idx.append(seen[v])
    return {"values": distinct, "index": idx}


def export_one(tradition_id: str, out_dir: Path) -> dict:
    tradition = get(tradition_id)
    idx = index.load(tradition_id)
    folder = out_dir / tradition_id
    folder.mkdir(parents=True, exist_ok=True)
    for old in list(folder.glob("emb.*.bin")) + list(folder.glob("meta.*.json")):
        old.unlink()

    scale = 127.0 / float(np.abs(idx.emb).max())
    emb_bytes = np.clip(np.rint(idx.emb * scale), -127, 127).astype(np.int8).tobytes()
    emb_name = f"emb.{_sha8(emb_bytes)}.i8.bin"
    (folder / emb_name).write_bytes(emb_bytes)

    columns: dict = {
        "n": len(idx.meta),
        "ref": [m["ref"] for m in idx.meta],
        "text": [m["text"] for m in idx.meta],
        "layers": {l.key: [m.get(l.key, "") for m in idx.meta] for l in tradition.layers},
    }
    if any(m.get("title") for m in idx.meta):
        columns["title"] = _dictionary([m.get("title", "") for m in idx.meta])
    meta_bytes = json.dumps(columns, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    meta_name = f"meta.{_sha8(meta_bytes)}.json"
    (folder / meta_name).write_bytes(meta_bytes)

    print(f"[{tradition_id}] web data: {emb_name} {len(emb_bytes) / 1e6:.2f} MB, {meta_name} {len(meta_bytes) / 1e6:.2f} MB")
    return {
        **tradition.public(),
        "verses": len(idx.meta),
        "emb": {"file": f"{tradition_id}/{emb_name}", "bytes": len(emb_bytes), "dtype": "int8", "scale": scale},
        "meta": {"file": f"{tradition_id}/{meta_name}", "bytes": len(meta_bytes)},
    }


def export(tradition_ids: list[str] | None = None, out_dir: Path = OUT_DIR) -> dict:
    wanted = set(tradition_ids or TRADITIONS)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"
    previous = {}
    if manifest_path.exists():
        previous = {t["id"]: t for t in json.loads(manifest_path.read_text(encoding="utf-8")).get("traditions", [])}
    entries = []
    for tradition_id in TRADITIONS:
        if tradition_id in wanted and index.is_built(tradition_id):
            entries.append(export_one(tradition_id, out_dir))
        elif tradition_id in previous:
            entries.append(previous[tradition_id])
    manifest = {"embeddingModel": index.MODEL_NAME, "dim": index.DIM, "traditions": entries}
    manifest_path.write_bytes(json.dumps(manifest, ensure_ascii=False, indent=1).encode("utf-8"))
    print(f"manifest: {manifest_path.relative_to(ROOT)} ({len(entries)} collections)")
    return manifest


if __name__ == "__main__":
    export()
    sys.exit(0)
