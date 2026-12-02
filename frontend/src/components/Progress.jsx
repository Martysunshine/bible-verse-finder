// Download progress for the first search: the language model, then the chosen text.
import { useEffect, useState } from 'react'

const STALL_MS = 30000

export default function Progress({ progress, collection, precision }) {
  const [stalled, setStalled] = useState(false)

  // If nothing has moved for a while, say so instead of showing a frozen bar.
  useEffect(() => {
    setStalled(false)
    const timer = setTimeout(() => setStalled(true), STALL_MS)
    return () => clearTimeout(timer)
  }, [progress && progress.loaded, progress && progress.what])

  const what = progress && progress.what === 'collection'
    ? `Loading the ${collection ? collection.name : 'text'}`
    : `Downloading the language model (${precision === 'fp32' ? '90' : '23'} MB, only once)`
  const pct = progress && progress.total ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : null
  return (
    <div className="progress" role="status" aria-live="polite">
      <span>{what}{pct !== null ? ` · ${pct}%` : '…'}</span>
      <progress max="100" value={pct === null ? undefined : pct} aria-label={what} />
      {stalled && (
        <span className="hint">
          This is taking longer than usual. Check your internet connection, or reload the page to try again.
        </span>
      )}
    </div>
  )
}
