"""Build and load the search index of a collection.

The index of a collection is two generated files under backend/data/<id>/:
    verses.npy   float32, one L2-normalised 384-d row per verse
    meta.json    one object per verse, in the same order as the rows

They are derived from texts/ and are not kept in git; `python -m backend.prepare`
(or the first `npm run dev`) builds them.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from . import search
from .traditions import ROOT, get

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
DIM = 384
DATA_DIR = Path(os.getenv("VERSE_FINDER_DATA", ROOT / "backend" / "data"))

_encoder = None


@dataclass(frozen=True)
class Index:
    tradition_id: str
    emb: np.ndarray
    meta: list[dict]


def paths(tradition_id: str) -> tuple[Path, Path]:
    folder = DATA_DIR / tradition_id
    return folder / "verses.npy", folder / "meta.json"


def is_built(tradition_id: str) -> bool:
    emb_path, meta_path = paths(tradition_id)
    return emb_path.exists() and meta_path.exists()


def get_encoder():
    """The sentence-transformers model, loaded once (the first call downloads it)."""
    global _encoder
    if _encoder is None:
        from sentence_transformers import SentenceTransformer

        _encoder = SentenceTransformer(MODEL_NAME)
    return _encoder


def encode_query(text: str) -> np.ndarray:
    return get_encoder().encode([text], normalize_embeddings=True).astype(np.float32)[0]


def build(tradition_id: str, *, show_progress: bool = True) -> Index:
    """Read the source text, embed the English of every verse and write the index."""
    tradition = get(tradition_id)
    if not tradition.source_path.exists():
        raise FileNotFoundError(f"Source text not found: {tradition.source_path}")
    meta = tradition.load()
    print(f"[{tradition_id}] embedding {len(meta)} verses (runs once)...", flush=True)
    emb = get_encoder().encode(
        [m["text"] for m in meta], normalize_embeddings=True, show_progress_bar=show_progress
    ).astype(np.float32)

    emb_path, meta_path = paths(tradition_id)
    emb_path.parent.mkdir(parents=True, exist_ok=True)
    # Write next to the target and swap in, so an interrupted build leaves no half file.
    tmp_emb, tmp_meta = emb_path.with_suffix(".npy.tmp"), meta_path.with_suffix(".json.tmp")
    with open(tmp_emb, "wb") as f:
        np.save(f, emb)
    with open(tmp_meta, "w", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp_emb, emb_path)
    os.replace(tmp_meta, meta_path)
    print(f"[{tradition_id}] wrote {emb_path.relative_to(ROOT)} and {meta_path.relative_to(ROOT)}", flush=True)
    return Index(tradition_id, emb, meta)


def load(tradition_id: str) -> Index:
    emb_path, meta_path = paths(tradition_id)
    emb = search.l2_normalize(np.load(emb_path).astype(np.float32))
    with open(meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)
    if emb.shape[0] != len(meta) or emb.shape[1] != DIM:
        raise ValueError(
            f"Index of '{tradition_id}' is inconsistent ({emb.shape} vectors, {len(meta)} verses). "
            f"Rebuild it with: python -m backend.prepare --tradition {tradition_id} --force"
        )
    return Index(tradition_id, emb, meta)
