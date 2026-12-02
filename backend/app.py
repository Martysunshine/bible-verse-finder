"""FastAPI backend: semantic verse search over five scripture collections.

Run from the repository root:
    python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
or simply `npm run dev`, which also starts the web UI.

Environment:
    AUTO_BUILD_EMBEDS=0   do not build a missing index at startup
    ENABLE_RERANKER=1     re-rank candidates with a cross-encoder (slower)
"""
from __future__ import annotations

import os
from math import tanh

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import index, search
from .traditions import DEFAULT_TRADITION, TRADITIONS, get

AUTO_BUILD = os.getenv("AUTO_BUILD_EMBEDS", "1") != "0"

INDEXES: dict[str, index.Index] = {}
for _tid in TRADITIONS:
    if not index.is_built(_tid):
        if not AUTO_BUILD:
            continue
        index.build(_tid)
    INDEXES[_tid] = index.load(_tid)

index.get_encoder()

RERANKER = None
if os.getenv("ENABLE_RERANKER", "").lower() in ("1", "true", "yes"):
    try:
        from sentence_transformers import CrossEncoder

        RERANKER = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
    except Exception:  # the reranker is optional; search works without it
        RERANKER = None


class RecommendReq(BaseModel):
    text: str
    k: int = 3
    candidates: int = 40


class Passage(BaseModel):
    ref: str
    book: str
    chapter: int
    verse: int
    title: str | None = None
    text: str
    layers: dict[str, str] = {}
    score: float
    why: str


class RecommendRes(BaseModel):
    tradition: str
    query: str
    results: list[Passage]


def find(tradition_id: str, text: str, k: int = 3, candidates: int = 40) -> list[dict]:
    """The search itself, independent of HTTP.

    Raises KeyError for an unknown or unbuilt collection and ValueError when the
    description is shorter than ten words.
    """
    tradition = get(tradition_id)
    if tradition_id not in INDEXES:
        raise KeyError(f"The index of '{tradition_id}' has not been built yet.")
    if search.count_words(text) < search.MIN_WORDS:
        raise ValueError(search.MIN_WORDS_MESSAGE)

    idx = INDEXES[tradition_id]
    k_final, n_cand = search.clamp_request(k, candidates)
    ranked = search.top_candidates(idx.emb, index.encode_query(text), n_cand)

    if RERANKER is not None:
        scores = RERANKER.predict([(text, idx.meta[i]["text"]) for _, i in ranked]).tolist()
        reranked = sorted(zip(scores, (i for _, i in ranked)), key=lambda pair: pair[0], reverse=True)
        ranked = [((tanh(float(s) / 5) + 1) / 2, i) for s, i in reranked]

    query_keys = search.keywords(text)
    results = []
    for score, i in ranked[:k_final]:
        verse = idx.meta[i]
        results.append({
            "ref": verse["ref"],
            "book": verse["book"],
            "chapter": verse["chapter"],
            "verse": verse["verse"],
            "title": verse.get("title") or None,
            "text": verse["text"],
            "layers": {l.key: verse.get(l.key, "") for l in tradition.layers if verse.get(l.key)},
            "score": float(score),
            "why": search.explain(query_keys, verse["text"]),
        })
    return results


app = FastAPI(title="Verse Finder API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    # No cookies or credentials are used, so a wildcard origin is safe here.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "title": "Verse Finder API",
        "health": "/health",
        "traditions": "/traditions",
        "recommend": "/recommend/{tradition}",
        "models": {"encoder": index.MODEL_NAME, "reranker": bool(RERANKER)},
    }


@app.get("/health")
def health():
    counts = {tid: len(idx.meta) for tid, idx in INDEXES.items()}
    return {"ok": True, "verses": sum(counts.values()), "collections": counts, "reranker": bool(RERANKER)}


@app.get("/traditions")
def traditions():
    return [
        {**t.public(), "available": t.id in INDEXES, "verses": len(INDEXES[t.id].meta) if t.id in INDEXES else 0}
        for t in TRADITIONS.values()
    ]


@app.post("/recommend/{tradition_id}", response_model=RecommendRes)
def recommend_in(tradition_id: str, req: RecommendReq):
    try:
        results = find(tradition_id, req.text, req.k, req.candidates)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e.args[0])) from None
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from None
    return RecommendRes(tradition=tradition_id, query=req.text, results=results)


@app.post("/recommend", response_model=RecommendRes)
def recommend(req: RecommendReq):
    """Kept from the first version of this project: searches the Bible."""
    return recommend_in(DEFAULT_TRADITION, req)
