import { useRef, useState, type ChangeEvent } from 'react'
import { ApiError, pantryApi } from '../../lib/api'
import type { DuplicateMode, ImportDuplicate } from '../../types'
import './data.css'

const maxImportBytes = 2 * 1024 * 1024
const maxListedProblems = 8

type PantryDataPanelProps = {
  onImported: (message: string) => void
}

type SelectedFile = { name: string; text: string }

type Problem = {
  message: string
  details: string[]
  duplicates: ImportDuplicate[]
}

function describeField(field: string): string {
  const [section, index, ...rest] = field.split('.')
  if (section !== 'items' || index === undefined) return field || 'File'
  const row = `Item ${Number(index) + 1}`
  return rest.length > 0 ? `${row}, ${rest.join('.')}` : row
}

function describeDuplicate(duplicate: ImportDuplicate): string {
  const reason = duplicate.reason === 'already-in-pantry'
    ? 'already in your pantry'
    : 'repeated in the file'
  return `Item ${duplicate.row}, ${duplicate.name}: ${reason}`
}

function toProblem(error: unknown): Problem {
  if (error instanceof ApiError) {
    return {
      message: error.message,
      details: error.duplicates.length > 0
        ? error.duplicates.map(describeDuplicate)
        : error.issues.map((issue) => `${describeField(issue.field)}: ${issue.message}`),
      duplicates: error.duplicates,
    }
  }
  return {
    message: error instanceof Error ? error.message : 'Something went wrong',
    details: [],
    duplicates: [],
  }
}

function countItems(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`
}

export function PantryDataPanel({ onImported }: PantryDataPanelProps) {
  const [file, setFile] = useState<SelectedFile | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const busyRef = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function runExclusive(work: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setIsBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (error: unknown) {
      setProblem(toProblem(error))
    } finally {
      busyRef.current = false
      setIsBusy(false)
    }
  }

  function exportPantry() {
    void runExclusive(async () => {
      const data = await pantryApi.exportPantry()
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = `catatouille-pantry-${data.exportedAt.slice(0, 10)}.json`
      link.click()
      // Revoking straight away can cancel the download in some browsers.
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    })
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    // Clearing the input lets the same file be chosen again after it is fixed.
    event.target.value = ''
    if (!selected) return

    setFile(null)
    void runExclusive(async () => {
      if (selected.size > maxImportBytes) {
        throw new Error('The file is larger than 2 MB. Nothing was imported')
      }
      setFile({ name: selected.name, text: await selected.text() })
    })
  }

  function importFile(mode: DuplicateMode) {
    if (!file) return
    void runExclusive(async () => {
      const summary = await pantryApi.importPantry(file.text, mode)
      setFile(null)
      onImported(
        summary.skippedCount > 0
          ? `Imported ${countItems(summary.importedCount)}, skipped ${countItems(summary.skippedCount)}`
          : `Imported ${countItems(summary.importedCount)}`,
      )
    })
  }

  const hasDuplicates = problem !== null && problem.duplicates.length > 0
  const hiddenProblems = (problem?.details.length ?? 0) - maxListedProblems

  return (
    <section className="data-section" id="data" aria-labelledby="data-heading">
      <div className="section-heading">
        <div>
          <h2 id="data-heading">Your data</h2>
          <p>Keep a copy of your pantry items and equipment, or bring one back</p>
        </div>
      </div>

      <div className="data-actions">
        <button className="secondary-button" type="button" onClick={exportPantry} disabled={isBusy}>
          Export pantry
        </button>
        <button
          className="secondary-button"
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isBusy}
        >
          Choose a file to import
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          onChange={chooseFile}
          aria-label="Pantry export file"
          hidden
        />
      </div>

      {problem && (
        <div className="data-problem" role="alert">
          <p>{problem.message}</p>
          {problem.details.length > 0 && (
            <ul>
              {problem.details.slice(0, maxListedProblems).map((detail, index) => (
                <li key={`${index}-${detail}`}>{detail}</li>
              ))}
              {hiddenProblems > 0 && <li>And {hiddenProblems} more</li>}
            </ul>
          )}
        </div>
      )}

      {file && (
        <div className="data-confirm">
          <p>
            Import <strong>{file.name}</strong>? Its items are added to your pantry, and its
            equipment settings replace the current ones.
          </p>
          <div className="data-actions">
            {hasDuplicates ? (
              <>
                <button className="primary-button" type="button" onClick={() => importFile('skip')} disabled={isBusy}>
                  Skip duplicates and import
                </button>
                <button className="secondary-button" type="button" onClick={() => importFile('keep')} disabled={isBusy}>
                  Import everything
                </button>
              </>
            ) : (
              <button className="primary-button" type="button" onClick={() => importFile('report')} disabled={isBusy}>
                {isBusy ? 'Importing…' : 'Import file'}
              </button>
            )}
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setFile(null)
                setProblem(null)
              }}
              disabled={isBusy}
            >
              Cancel import
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
