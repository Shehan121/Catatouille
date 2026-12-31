import { useCallback, useEffect, useState } from 'react'
import App from './App'
import { SignInPage } from './features/account/SignInPage'
import { ApiError, onSessionEnded, pantryApi } from './lib/api'
import { clearDeviceData, rememberAccount } from './lib/deviceData'
import { readOfflineCopy, type OfflineCopy } from './lib/offlineCopy'
import type { Session } from './types'

type GateState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'signed-out'; session: Session; message: string }
  | { status: 'signed-in'; email: string; offlineCopy: OfflineCopy | null }

/** With a copy to show, there is no point in waiting long for a server that is out of reach. */
const offlineCheckTimeoutMs = 4_000

/** Shows the kitchen to signed-in people and the sign-in page to everyone else. */
export function AccountGate() {
  const [state, setState] = useState<GateState>({ status: 'loading' })

  const enter = useCallback((email: string) => {
    rememberAccount(email)
    setState({ status: 'signed-in', email, offlineCopy: null })
  }, [])

  const checkSession = useCallback(async (message = '') => {
    const copy = readOfflineCopy()
    try {
      const session = await pantryApi.getSession(copy ? offlineCheckTimeoutMs : undefined)
      if (session.account) {
        enter(session.account.email)
        return
      }
      // Nobody is signed in, so nothing may stay readable on this device.
      if (copy) clearDeviceData()
      setState({ status: 'signed-out', session, message })
    } catch (error: unknown) {
      if (copy && error instanceof ApiError && error.kind === 'connection') {
        setState({ status: 'signed-in', email: copy.email, offlineCopy: copy })
        return
      }
      setState({ status: 'failed', message: error instanceof Error ? error.message : 'Something went wrong' })
    }
  }, [enter])

  useEffect(() => {
    const firstCheck = window.setTimeout(() => void checkSession())
    const stopListening = onSessionEnded(() => {
      void checkSession('Your session has ended. Sign in again to continue.')
    })
    return () => {
      window.clearTimeout(firstCheck)
      stopListening()
    }
  }, [checkSession])

  /** Throws when the server could not be told, because the session is still open then. */
  async function signOut() {
    await pantryApi.signOut()
    clearDeviceData()
    window.history.replaceState(null, '', window.location.pathname)
    await checkSession('You are signed out.')
  }

  if (state.status === 'signed-in') {
    return <App key={state.email} email={state.email} offlineCopy={state.offlineCopy} onSignOut={signOut} />
  }
  if (state.status === 'signed-out') {
    return <SignInPage session={state.session} message={state.message} onSignedIn={enter} />
  }
  return (
    <main className="account-page">
      {state.status === 'loading' ? (
        <p className="account-copy" role="status">Opening your kitchen</p>
      ) : (
        <div className="error-banner" role="alert">
          <span>{state.message}</span>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              void checkSession()
            }}
          >
            Try again
          </button>
        </div>
      )}
    </main>
  )
}
