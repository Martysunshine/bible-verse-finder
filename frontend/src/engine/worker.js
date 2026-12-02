// Browser engine, running in a Web Worker so the page stays responsive.
//
// Messages in:   { id, type: 'model', precision }      load the query encoder
//                { id, type: 'collection', tradition }  load one collection's data
//                { id, type: 'search', tradition, text, k }
// Messages out:  { id, type: 'progress', what, loaded, total }
//                { id, type: 'done', result }  or  { id, type: 'error', message }
//
// The description typed by the visitor never leaves this worker.

import * as transformers from '@huggingface/transformers'
import { loadEncoder } from '../lib/model.js'
import { search } from '../lib/search.js'

transformers.env.allowLocalModels = false
// transformers.js points the WebAssembly runtime at a CDN by default. The build already
// ships that file next to this worker (onnxruntime-web references it via import.meta.url),
// so clear the override and load it from this site instead.
transformers.env.backends.onnx.wasm.wasmPaths = undefined

const BASE = new URL(import.meta.env.BASE_URL, self.location.origin)
const DATA_CACHE = 'verse-finder-data-v1'

let manifest = null
let encoder = null
let encoderPrecision = null
let loaded = null // { id, emb, dim, scale, meta }

function post(id, type, extra) {
  self.postMessage({ id, type, ...extra })
}

async function getManifest() {
  if (!manifest) {
    // Small and changes on every data rebuild, so always revalidate it.
    const r = await fetch(new URL('data/manifest.json', BASE), { cache: 'no-cache' })
    if (!r.ok) throw new Error(`Could not load the collection list (HTTP ${r.status}).`)
    manifest = await r.json()
  }
  return manifest
}

// Fetch a content-hashed data file; cache-first, because its name changes when it changes.
async function fetchData(file, expectedBytes, onProgress) {
  const url = new URL('data/' + file, BASE)
  let cache = null
  try {
    cache = await caches.open(DATA_CACHE)
    const hit = await cache.match(url)
    if (hit) {
      onProgress(expectedBytes, expectedBytes)
      return await hit.arrayBuffer()
    }
  } catch { /* Cache Storage can be unavailable (private mode); just download */ }

  const r = await fetch(url)
  if (!r.ok) throw new Error(`Could not load ${file} (HTTP ${r.status}).`)
  const reader = r.body.getReader()
  const chunks = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    onProgress(received, expectedBytes)
  }
  const buf = new Uint8Array(received)
  let off = 0
  for (const c of chunks) { buf.set(c, off); off += c.length }
  if (cache) {
    cache.put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {})
    // Drop files of older data builds.
    cache.keys().then((keys) => {
      const live = new Set(manifest.traditions.flatMap((t) => [t.emb.file, t.meta.file]))
      for (const k of keys) {
        const name = decodeURIComponent(new URL(k.url).pathname).split('/data/')[1]
        if (name && !live.has(name)) cache.delete(k)
      }
    }).catch(() => {})
  }
  return buf.buffer
}

async function loadModel(id, precision) {
  if (encoder && encoderPrecision === precision) return
  const files = new Map()
  encoder = await loadEncoder(transformers, precision, (p) => {
    if (p.status === 'progress' && p.total) {
      files.set(p.file, { loaded: p.loaded, total: p.total })
      let l = 0, t = 0
      for (const f of files.values()) { l += f.loaded; t += f.total }
      post(id, 'progress', { what: 'model', loaded: l, total: t })
    }
  })
  encoderPrecision = precision
}

async function loadCollection(id, tradition) {
  if (loaded && loaded.id === tradition) return
  const m = await getManifest()
  const entry = m.traditions.find((t) => t.id === tradition)
  if (!entry) throw new Error(`Unknown collection: ${tradition}`)
  loaded = null // keep only one collection in memory
  const total = entry.emb.bytes + entry.meta.bytes
  let embDone = 0, metaDone = 0
  const report = () => post(id, 'progress', { what: 'collection', loaded: embDone + metaDone, total })
  const [embBuf, metaBuf] = await Promise.all([
    fetchData(entry.emb.file, entry.emb.bytes, (l) => { embDone = l; report() }),
    fetchData(entry.meta.file, entry.meta.bytes, (l) => { metaDone = l; report() }),
  ])
  loaded = {
    id: tradition,
    emb: new Int8Array(embBuf),
    dim: m.dim,
    scale: entry.emb.scale,
    meta: JSON.parse(new TextDecoder().decode(metaBuf)),
  }
}

self.onmessage = async ({ data }) => {
  const { id, type } = data
  try {
    if (type === 'manifest') {
      post(id, 'done', { result: await getManifest() })
    } else if (type === 'model') {
      await loadModel(id, data.precision)
      post(id, 'done', { result: true })
    } else if (type === 'collection') {
      await loadCollection(id, data.tradition)
      post(id, 'done', { result: true })
    } else if (type === 'search') {
      if (!encoder) throw new Error('The model is not loaded yet.')
      await loadCollection(id, data.tradition)
      const queryVec = await encoder(data.text)
      post(id, 'done', { result: search(loaded, queryVec, data.text, data.k || 3) })
    } else {
      throw new Error(`Unknown request: ${type}`)
    }
  } catch (e) {
    post(id, 'error', { message: String((e && e.message) || e) })
  }
}
