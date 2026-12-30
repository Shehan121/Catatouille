/** Kept per browser. Without a record, setup is offered while the kitchen is still empty. */
export type SetupRecord = 'dismissed' | 'completed'

const recordKey = 'catatouille.setup'

export function readSetupRecord(): SetupRecord | null {
  const stored = localStorage.getItem(recordKey)
  return stored === 'dismissed' || stored === 'completed' ? stored : null
}

export function saveSetupRecord(record: SetupRecord): void {
  localStorage.setItem(recordKey, record)
}
