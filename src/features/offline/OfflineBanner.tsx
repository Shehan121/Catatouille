import { WifiOff } from 'lucide-react'
import './offline.css'

type OfflineBannerProps = {
  /** When the server last confirmed what is on the page. */
  confirmedAt: string | null
  isChecking: boolean
  onReconnect: () => void
}

export function OfflineBanner({ confirmedAt, isChecking, onReconnect }: OfflineBannerProps) {
  const time = confirmedAt && new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(confirmedAt))

  return (
    <div className="offline-banner" role="status">
      <WifiOff size={17} strokeWidth={1.7} aria-hidden="true" />
      <span>
        <strong>No connection to your pantry server.</strong>{' '}
        {time ? `This is your pantry as of ${time}. ` : ''}
        You can look things up, but changes are not saved until you are connected again.
      </span>
      <button className="secondary-button" type="button" onClick={onReconnect} disabled={isChecking}>
        {isChecking ? 'Connecting…' : 'Reconnect'}
      </button>
    </div>
  )
}
