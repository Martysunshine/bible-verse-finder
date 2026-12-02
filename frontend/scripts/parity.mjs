// Parity test: does the in-browser engine return the same verses as the Python backend?
//
//   npm run parity            (needs `npm run build:data` first)
//
// Runs the exact browser code (src/lib/*) in Node against the generated web data and
// compares with backend/tests/golden.json, the answers of the original Python apps.
// Reports, per model precision: query-vector agreement (cosine), how often the top
// verse is the same, and how many of the top-3 verses are shared.

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import * as transformers from '@huggingface/transformers'
import { loadEncoder, PRECISIONS } from '../src/lib/model.js'
import { search, topK } from '../src/lib/search.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const DATA = path.join(here, '..', 'public', 'data')
const GOLDEN = path.join(here, '..', '..', 'backend', 'tests', 'golden.json')
const GATE = { top1: 0.8, overlap3: 0.8 }

const golden = JSON.parse(await readFile(GOLDEN, 'utf8'))
const manifest = JSON.parse(await readFile(path.join(DATA, 'manifest.json'), 'utf8'))

const collections = {}
for (const t of manifest.traditions) {
  const buf = await readFile(path.join(DATA, t.emb.file))
  collections[t.id] = {
    emb: new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength),
    dim: manifest.dim,
    scale: t.emb.scale,
    meta: JSON.parse(await readFile(path.join(DATA, t.meta.file), 'utf8')),
  }
}

const refOf = (tid, o) => {
  // golden.json stores book/chapter/verse; build the reference the web data uses
  if (tid === 'gita') return `Bhagavad Gita ${o.chapter}.${o.verse}`
  if (tid === 'dhammapada') return `Dhammapada ${o.verse}`
  return `${o.book} ${o.chapter}:${o.verse}`
}

const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)

// int8 storage alone (python query vectors): how close is it to float32?
{
  let same = 0, total = 0
  for (const [tid, g] of Object.entries(golden.traditions)) {
    for (const row of g.results) {
      const q = Float32Array.from(golden.queryVectors[row.q])
      const got = topK(collections[tid].emb, manifest.dim, collections[tid].scale, q, 3).map((x) => x.i)
      same += got.filter((i) => row.top10Idx.slice(0, 3).includes(i)).length
      total += 3
    }
  }
  console.log(`int8 storage with the backend's query vectors: ${same}/${total} top-3 verses shared`)
}

let failed = false
for (const precision of Object.keys(PRECISIONS)) {
  const encode = await loadEncoder(transformers, precision)
  const qv = []
  for (const q of golden.queries) qv.push(await encode(q))
  const cosines = qv.map((v, i) => cos(v, golden.queryVectors[i]))

  let top1 = 0, shared = 0, rows = 0
  const misses = []
  for (const [tid, g] of Object.entries(golden.traditions)) {
    for (const row of g.results) {
      const got = search(collections[tid], qv[row.q], golden.queries[row.q], 3).map((r) => r.ref)
      const want = row.top.map((o) => refOf(tid, o))
      rows++
      if (got[0] === want[0]) top1++
      else misses.push(`${tid} q${row.q}: ${got[0]} instead of ${want[0]}`)
      shared += got.filter((r) => want.includes(r)).length
    }
  }
  const t1 = top1 / rows, o3 = shared / (rows * 3)
  const pass = t1 >= GATE.top1 && o3 >= GATE.overlap3
  console.log(
    `\n${precision}: query cosine vs backend min ${Math.min(...cosines).toFixed(4)} ` +
      `mean ${(cosines.reduce((a, b) => a + b, 0) / cosines.length).toFixed(4)} | ` +
      `same top verse ${top1}/${rows} (${(t1 * 100).toFixed(0)}%) | ` +
      `top-3 shared ${shared}/${rows * 3} (${(o3 * 100).toFixed(0)}%) | ${pass ? 'PASS' : 'FAIL'}`
  )
  if (misses.length) console.log('  different top verse: ' + misses.slice(0, 8).join('; '))
  if (precision === 'q8' && !pass) failed = true
}
process.exit(failed ? 1 : 0)
