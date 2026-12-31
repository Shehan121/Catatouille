import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AccountGate } from './AccountGate.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountGate />
  </StrictMode>,
)

// The development server has no offline files, and stale ones would hide changes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
    console.warn('The app will not open without a connection', error)
  })
}
