import { CookingPot } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, pantryApi } from '../../lib/api'
import type { Session } from '../../types'
import './account.css'

/** Keep in step with minPasswordLength in server/src/schemas.ts. */
const minPasswordLength = 10

type SignInPageProps = {
  session: Session
  /** Why the page is shown, when that is not obvious. */
  message: string
  onSignedIn: (email: string) => void
}

function describeError(error: unknown): string {
  if (error instanceof ApiError && error.issues.length > 0) {
    return error.issues.map((issue) => issue.message).join('. ')
  }
  return error instanceof Error ? error.message : 'Something went wrong'
}

export function SignInPage({ session, message, onSignedIn }: SignInPageProps) {
  const [isNew, setIsNew] = useState(session.isFirstAccount)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordShown, setIsPasswordShown] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isBusy) return
    setIsBusy(true)
    setError('')
    try {
      const account = isNew
        ? await pantryApi.signUp(email, password)
        : await pantryApi.signIn(email, password)
      onSignedIn(account.email)
    } catch (failure: unknown) {
      setError(describeError(failure))
      setIsBusy(false)
    }
  }

  return (
    <main className="account-page">
      <p className="brand account-brand">
        <CookingPot size={20} strokeWidth={1.7} aria-hidden="true" /> catatouille
      </p>
      <section className="account-card" aria-labelledby="account-heading">
        <h1 id="account-heading">{isNew ? 'Create an account' : 'Sign in'}</h1>
        <p className="account-copy" role="status">{message}</p>
        {isNew && (
          <p className="account-copy">
            {session.isFirstAccount
              ? 'This is the first account on this server. It takes over anything already saved here.'
              : 'A new account starts with an empty pantry that only you can see.'}
          </p>
        )}

        <form className="item-form" onSubmit={(event) => void submit(event)}>
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              aria-describedby={error ? 'account-error' : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type={isPasswordShown ? 'text' : 'password'}
              name="password"
              autoComplete={isNew ? 'new-password' : 'current-password'}
              required
              minLength={isNew ? minPasswordLength : undefined}
              maxLength={200}
              value={password}
              aria-describedby={error ? 'account-error' : isNew ? 'password-help' : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="account-toggle">
            <input
              type="checkbox"
              checked={isPasswordShown}
              onChange={() => setIsPasswordShown((isShown) => !isShown)}
            />
            Show password
          </label>
          {isNew && (
            <p className="account-copy" id="password-help">
              At least {minPasswordLength} characters. There are no reset emails, so keep it somewhere safe.
            </p>
          )}
          {error && <p className="form-error" id="account-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={isBusy}>
            {isBusy ? 'One moment…' : isNew ? 'Create account' : 'Sign in'}
          </button>
        </form>

        {session.isFirstAccount ? null : isNew || session.isSignUpOpen ? (
          <button
            className="account-switch"
            type="button"
            onClick={() => {
              setIsNew(!isNew)
              setError('')
            }}
          >
            {isNew ? 'I already have an account' : 'Create a new account'}
          </button>
        ) : null}
      </section>
    </main>
  )
}
