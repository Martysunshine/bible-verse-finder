// Word rules shared by the UI and the browser engine.
// They mirror backend/search.py exactly; keep the two in step.

export const MIN_WORDS = 10
export const MAX_CHARS = 2000
export const MIN_WORDS_MESSAGE = 'Please enter at least 10 words for better context.'

const TOKEN = /[A-Za-z]+(?:'[A-Za-z]+)?/g
const STOP = new Set(
  ("a an and are as at be but by for from has have i in is it its nor not of on or so that " +
    "the their there these this to was were will with your you're you").split(' ')
)

export function tokenize(text) {
  return (text.match(TOKEN) || []).map((w) => w.toLowerCase())
}

export function countWords(text) {
  return (text.match(TOKEN) || []).length
}

/** The most frequent non-stopword tokens, most frequent first (ties keep first-seen order). */
export function keywords(text, topk = 6) {
  const counts = new Map()
  for (const t of tokenize(text)) {
    if (!STOP.has(t)) counts.set(t, (counts.get(t) || 0) + 1)
  }
  return [...counts.entries()]
    .map(([word, n], order) => ({ word, n, order }))
    .sort((a, b) => b.n - a.n || a.order - b.order)
    .slice(0, topk)
    .map((x) => x.word)
}

export function explain(queryKeys, passageText) {
  const passageKeys = new Set(keywords(passageText))
  const overlap = queryKeys.filter((k) => passageKeys.has(k))
  return overlap.length ? 'matches themes: ' + overlap.join(', ') : 'strong semantic match to your description'
}
