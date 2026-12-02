import { useEffect, useMemo, useRef, useState } from 'react'
import { createEngine, ENGINE } from './engine/index.js'
import { countWords, MAX_CHARS, MIN_WORDS } from './lib/text.js'
import { PRECISIONS } from './lib/model.js'
import CollectionPicker from './components/CollectionPicker.jsx'
import ResultCard from './components/ResultCard.jsx'
import Progress from './components/Progress.jsx'

const REPO = 'https://github.com/Martysunshine/bible-verse-finder'
const EXAMPLES = [
  'I feel anxious and afraid about the future and I need some peace of mind tonight.',
  'How should I treat people who have hurt me and done me wrong at work this year?',
  'I lost someone I love and I am grieving, and I am looking for words of comfort.',
]

const engine = createEngine()
const saveData = typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData

function collectionFromHash() {
  const m = /^#\/([a-z]+)$/.exec(window.location.hash)
  return m ? m[1] : null
}

export default function App() {
  const [collections, setCollections] = useState([])
  const [listError, setListError] = useState('')
  const [selected, setSelected] = useState(collectionFromHash)
  const [precision, setPrecision] = useState('q8')
  const [text, setText] = useState('')
  const [prep, setPrep] = useState({ state: 'idle' }) // idle | loading | ready | error
  const [progress, setProgress] = useState(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const resultsRef = useRef(null)
  const prepKey = useRef('')
  const prepPromise = useRef(null)

  const words = useMemo(() => countWords(text), [text])
  const current = collections.find((c) => c.id === selected) || null
  const browser = ENGINE === 'browser'

  useEffect(() => {
    engine.listCollections()
      .then(setCollections)
      .catch((e) => setListError(String(e.message || e)))
  }, [])

  useEffect(() => {
    const onHash = () => setSelected(collectionFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function choose(id) {
    setSelected(id)
    setResults(null)
    setError('')
    if (window.location.hash !== '#/' + id) window.history.replaceState(null, '', '#/' + id)
  }

  // Load what a search in this collection needs; repeated calls share one download.
  function prepare(id, prec) {
    const key = `${id}|${prec}`
    if (prepKey.current === key && prepPromise.current) return prepPromise.current
    prepKey.current = key
    setPrep({ state: 'loading' })
    setProgress(null)
    prepPromise.current = engine.prepare(id, { precision: prec, onProgress: setProgress })
      .then(() => {
        if (prepKey.current === key) { setPrep({ state: 'ready' }); setProgress(null) }
      })
      .catch((e) => {
        if (prepKey.current === key) {
          setPrep({ state: 'error', message: String(e.message || e) })
          prepKey.current = ''
          prepPromise.current = null
        }
        throw e
      })
    return prepPromise.current
  }

  // Start downloading as soon as a text is picked (unless the visitor asked to save data).
  useEffect(() => {
    if (selected && current && !saveData) prepare(selected, precision).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, precision, current])

  async function onSearch(e) {
    e.preventDefault()
    if (!selected || words < MIN_WORDS || busy) return
    setBusy(true)
    setError('')
    setResults(null)
    try {
      await prepare(selected, precision)
      const found = await engine.search(selected, text, 3)
      setResults(found)
      requestAnimationFrame(() => resultsRef.current && resultsRef.current.focus())
    } catch (err) {
      setError(String(err.message || err))
    } finally {
      setBusy(false)
    }
  }

  const canSearch = Boolean(selected) && words >= MIN_WORDS && !busy

  return (
    <div className="page">
      <header className="hero">
        <h1>Verse Finder</h1>
        <p className="lede">
          Describe what is on your mind in your own words. Verse Finder looks for passages that speak to it in
          five sacred texts, by meaning rather than by keyword.
        </p>
      </header>

      <main>
        <form onSubmit={onSearch} aria-describedby="privacy-note">
          <fieldset className="step">
            <legend><span className="step-no" aria-hidden="true">1</span> Choose a text</legend>
            {listError
              ? <p className="error" role="alert">Could not load the list of texts: {listError}</p>
              : <CollectionPicker collections={collections} selected={selected} onChoose={choose} showSizes={browser} />}
          </fieldset>

          <div className="step">
            <label htmlFor="description" className="legend">
              <span className="step-no" aria-hidden="true">2</span> Describe your situation
            </label>
            <textarea
              id="description"
              value={text}
              maxLength={MAX_CHARS}
              rows={5}
              onChange={(e) => setText(e.target.value)}
              placeholder="For example: I have a hard decision to make at work and I am afraid of choosing wrong…"
              aria-describedby="word-count"
            />
            <div className="below-input">
              <span id="word-count" className={words >= MIN_WORDS ? 'count ok' : 'count'} aria-live="polite">
                {words} {words === 1 ? 'word' : 'words'}
                {words < MIN_WORDS && ` · at least ${MIN_WORDS} needed`}
              </span>
              <span className="hint">English works best: the search reads the English translations.</span>
            </div>
            <div className="examples" role="group" aria-label="Example descriptions">
              {EXAMPLES.map((ex) => (
                <button type="button" key={ex} className="chip" onClick={() => setText(ex)}>{ex}</button>
              ))}
            </div>
          </div>

          <div className="actions">
            <button type="submit" className="primary" disabled={!canSearch}>
              {busy ? 'Searching…' : 'Find passages'}
            </button>
            {!selected && <span className="hint">Choose a text first.</span>}
            {browser && (
              <details className="settings">
                <summary>Search settings</summary>
                <fieldset>
                  <legend>Model size</legend>
                  {Object.entries(PRECISIONS).map(([key, p]) => (
                    <label key={key} className="radio">
                      <input type="radio" name="precision" value={key} checked={precision === key}
                        onChange={() => setPrecision(key)} />
                      {p.label}
                    </label>
                  ))}
                  <p className="hint">
                    In our tests, Fast found the same top passage as the full Python version 83% of the time,
                    Exact 95%.
                  </p>
                </fieldset>
              </details>
            )}
          </div>

          {browser && prep.state === 'loading' && <Progress progress={progress} collection={current} precision={precision} />}
          {prep.state === 'error' && <p className="error" role="alert">{prep.message}</p>}
        </form>

        {error && <p className="error" role="alert">{error}</p>}

        {results && (
          <section className="results" aria-labelledby="results-title" ref={resultsRef} tabIndex={-1}>
            <h2 id="results-title">
              {results.length ? `Passages from the ${current ? current.name : 'text'}` : 'No passages found'}
            </h2>
            {results.map((r, i) => (
              <ResultCard key={r.ref + i} result={r} collection={current} rank={i + 1} />
            ))}
            <p className="hint">
              Scores show how similar a passage's wording is to yours (0 to 1). They are not comparable between
              different texts.
            </p>
          </section>
        )}
      </main>

      <footer>
        <p id="privacy-note">
          {browser
            ? 'Everything runs in your browser: your description is never sent anywhere. The texts and the language model are downloaded once and kept in your browser’s cache.'
            : 'Running against your local backend: your description only goes to your own computer.'}
        </p>
        {current && <p className="credit">{current.name}: {current.credit}</p>}
        <p>
          Passages are shown without commentary and are not religious guidance.{' '}
          <a href={`${REPO}/blob/main/SOURCES.md`}>Sources of the texts</a> ·{' '}
          <a href={REPO}>Source code</a>
        </p>
      </footer>
    </div>
  )
}
