import { useState } from 'react'
import type { HistoryEntry } from '../../types'
import './history.css'

const collapsedCount = 10

type HistoryPanelProps = {
  history: HistoryEntry[]
  emptyMessage: string
}

const recordedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
// Use-by dates have no time, so they are formatted in UTC to keep the calendar day.
const useByFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })

export function HistoryPanel({ history, emptyMessage }: HistoryPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const consumedCount = history.filter((entry) => entry.outcome === 'consumed').length
  const visible = showAll ? history : history.slice(0, collapsedCount)

  return (
    <section className="history-section" id="history" aria-labelledby="history-heading">
      <div className="section-heading">
        <div>
          <h2 id="history-heading">Food history</h2>
          <p>What you used and what went to waste, newest first</p>
        </div>
        {history.length > 0 && (
          <span className="item-total">
            {consumedCount} used, {history.length - consumedCount} thrown away
          </span>
        )}
      </div>

      {history.length === 0 ? (
        <p className="empty-note">{emptyMessage}</p>
      ) : (
        <ol className="history-list">
          {visible.map((entry) => (
            <li key={entry.id}>
              <span>
                <strong>{entry.name}</strong>
                <small>
                  {entry.amount} · {entry.category} · {entry.useBy
                    ? `Use by ${useByFormat.format(new Date(`${entry.useBy}T00:00:00.000Z`))}`
                    : 'No date'}
                </small>
              </span>
              <span className="history-outcome">
                <span className={entry.outcome === 'discarded' ? 'is-discarded' : undefined}>
                  {entry.outcome === 'consumed' ? 'Used' : 'Thrown away'}
                </span>
                <time dateTime={entry.recordedAt}>{recordedFormat.format(new Date(entry.recordedAt))}</time>
              </span>
            </li>
          ))}
        </ol>
      )}
      {history.length > collapsedCount && (
        <button className="secondary-button" type="button" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show recent only' : `Show all ${history.length}`}
        </button>
      )}
    </section>
  )
}
