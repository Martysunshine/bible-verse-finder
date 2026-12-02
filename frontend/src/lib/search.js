// Similarity search over one collection, shared by the browser worker and the parity test.
// The data format is written by backend/export_web.py.

import { explain, keywords } from './text.js'

/**
 * Top-k rows of an int8 embedding matrix for a normalised float query.
 * Returns [{ i, score }] best first; score is the cosine similarity.
 */
export function topK(emb, dim, scale, query, k) {
  const n = emb.length / dim
  const best = [] // small sorted list, best first
  for (let row = 0; row < n; row++) {
    let dot = 0
    const off = row * dim
    for (let j = 0; j < dim; j++) dot += emb[off + j] * query[j]
    const score = dot / scale
    if (best.length < k || score > best[best.length - 1].score) {
      let pos = best.length < k ? best.length : k - 1
      if (best.length < k) best.push(null)
      while (pos > 0 && best[pos - 1].score < score) {
        best[pos] = best[pos - 1]
        pos--
      }
      best[pos] = { i: row, score }
    }
  }
  return best
}

/** Look up a verse row from the column-oriented meta file. */
export function verseAt(meta, i) {
  const layers = {}
  for (const [key, values] of Object.entries(meta.layers || {})) {
    if (values[i]) layers[key] = values[i]
  }
  const title = meta.title ? meta.title.values[meta.title.index[i]] : ''
  return { ref: meta.ref[i], text: meta.text[i], title: title || null, layers }
}

/** Full search: top-k verses with the same "why" text as the Python backend. */
export function search({ emb, dim, scale, meta }, queryVec, queryText, k = 3) {
  const queryKeys = keywords(queryText)
  return topK(emb, dim, scale, queryVec, k).map(({ i, score }) => {
    const v = verseAt(meta, i)
    return { ...v, score, why: explain(queryKeys, v.text) }
  })
}
