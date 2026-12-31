const prefix = 'catatouille.'
const accountKey = `${prefix}account`

/** Everything this app keeps in the browser is named with the prefix. */
export function clearDeviceData(): void {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) {
      if (key.startsWith(prefix)) storage.removeItem(key)
    }
  }
}

/** Forgets what another account left behind, for example after its session ended by itself. */
export function rememberAccount(email: string): void {
  const previous = localStorage.getItem(accountKey)
  if (previous !== null && previous !== email) clearDeviceData()
  localStorage.setItem(accountKey, email)
}
