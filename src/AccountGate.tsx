import { useCallback, useEffect, useState } from 'react'
import App from './App'
import { SignInPage } from './features/account/SignInPage'
import { onSessionEnded, pantryApi } from './lib/api'
import { clearDeviceData, rememberAccount } from './lib/deviceData'
import type { Session } from './types'

type GateState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'signed-out'; session: Session; message: string }
  | { status: 'signed-in'; email: string }

/** Shows the kitchen to signed-in people and the sign-in page to everyone else. */
export function AccountGate() {
  const [state, setState] = useState<GateState>({ status: 'loading' })

  const enter = useCallback((email: string) => {
    rememberAccount(email)
    setState({ status: 'signed-in', email })
  }, [])

  const checkSession = useCallback(async (message = '') => {
    try {
      const session = await pantryApi.getSession()
      if (session.account) enter(session.account.email)
      else setState({ status: 'signed-out', session, message })
    } catch (error: unknown) {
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
    return <App key={state.email} email={state.email} onSignOut={signOut} />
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
