// Two engines behind one interface:
//   api      the FastAPI backend (local development, `npm run dev`)
//   browser  everything in the visitor's browser (GitHub Pages)
//
// interface:
//   kind                                   'api' | 'browser'
//   listCollections() -> [{ id, name, faith, edition, credit, layers, verses, sizeBytes? }]
//   prepare(collectionId, { precision, onProgress })   load what a search needs
//   search(collectionId, text, k) -> [{ ref, text, title, layers, score, why }]

import { MIN_WORDS_MESSAGE, countWords, MIN_WORDS } from '../lib/text.js'

/* global __ENGINE__ */
export const ENGINE = typeof __ENGINE__ === 'string' ? __ENGINE__ : 'api'

function apiEngine() {
  const API = import.meta.env.VITE_API_BASE || ''
  async function call(path, body) {
    const r = await fetch(API + path, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : undefined)
    if (!r.ok) {
      const data = await r.json().catch(() => ({ detail: r.statusText }))
      throw new Error(data.detail || `HTTP ${r.status}`)
    }
    return r.json()
  }
  return {
    kind: 'api',
    async listCollections() {
      return (await call('/traditions')).filter((t) => t.available)
    },
    async prepare() {},
    async search(id, text, k = 3) {
      return (await call(`/recommend/${encodeURIComponent(id)}`, { text, k, candidates: 40 })).results
    },
  }
}

function browserEngine() {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  let next = 0
  const pending = new Map()
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id)
    if (!p) return
    if (data.type === 'progress') { p.onProgress && p.onProgress(data); return }
    pending.delete(data.id)
    if (data.type === 'done') p.resolve(data.result)
    else p.reject(new Error(data.message))
  }
  function request(message, onProgress) {
    const id = ++next
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, onProgress })
      worker.postMessage({ id, ...message })
    })
  }
  let precision = 'q8'
  return {
    kind: 'browser',
    async listCollections() {
      const m = await request({ type: 'manifest' })
      return m.traditions.map((t) => ({ ...t, sizeBytes: t.emb.bytes + t.meta.bytes }))
    },
    async prepare(id, opts = {}) {
      precision = opts.precision || precision
      await request({ type: 'model', precision }, opts.onProgress)
      await request({ type: 'collection', tradition: id }, opts.onProgress)
    },
    async search(id, text, k = 3) {
      if (countWords(text) < MIN_WORDS) throw new Error(MIN_WORDS_MESSAGE)
      return request({ type: 'search', tradition: id, text, k })
    },
  }
}

export function createEngine() {
  return ENGINE === 'browser' ? browserEngine() : apiEngine()
}
