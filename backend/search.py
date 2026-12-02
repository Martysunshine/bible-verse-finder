"""Shared search helpers: word counting, keyword overlap and top-k retrieval.

Everything here is pure (numpy only), so the same rules can be tested without
loading the embedding model. The browser engine in frontend/src/lib/text.js
mirrors these functions; keep the two in step.
"""
from __future__ import annotations

import re
from collections import Counter

import numpy as np

MIN_WORDS = 10
MIN_WORDS_MESSAGE = "Please enter at least 10 words for better context."

TOKEN = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")
STOP = frozenset(
    "a an and are as at be but by for from has have i in is it its nor not of on or so that "
    "the their there these this to was were will with your you're you".split()
)


def tokenize(text: str) -> list[str]:
    return [w.lower() for w in TOKEN.findall(text)]


def count_words(text: str) -> int:
    return len(TOKEN.findall(text))


def keywords(text: str, topk: int = 6) -> list[str]:
    """The most frequent non-stopword tokens, most frequent first."""
    toks = [t for t in tokenize(text) if t not in STOP]
    if not toks:
        return []
    return [w for w, _ in Counter(toks).most_common(topk)]


def explain(query_keys: list[str], passage_text: str) -> str:
    """A short, honest reason: shared keywords if there are any."""
    passage_keys = set(keywords(passage_text))
    overlap = [kw for kw in query_keys if kw in passage_keys]
    if overlap:
        return "matches themes: " + ", ".join(overlap)
    return "strong semantic match to your description"


def l2_normalize(x: np.ndarray) -> np.ndarray:
    denom = np.linalg.norm(x, axis=1, keepdims=True) + 1e-12
    return x / denom


def clamp_request(k: int, candidates: int) -> tuple[int, int]:
    """Bounds used by every endpoint: 3..10 results from 3..100 candidates."""
    k_final = max(3, min(10, k))
    n_cand = max(k_final, min(100, candidates))
    return k_final, n_cand


def top_candidates(emb: np.ndarray, query_vec: np.ndarray, n_cand: int) -> list[tuple[float, int]]:
    """The n_cand most similar rows as (cosine similarity, row index), best first.

    Both sides are L2-normalised, so the dot product is the cosine similarity.
    """
    sims = emb @ query_vec
    n = min(n_cand, sims.shape[0])
    top_idx = np.argpartition(-sims, kth=n - 1)[:n]
    top_sorted = top_idx[np.argsort(-sims[top_idx])]
    return [(float(sims[i]), int(i)) for i in top_sorted]
