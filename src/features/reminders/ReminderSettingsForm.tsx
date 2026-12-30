import type { NotificationState } from '../../lib/reminderNotifications'
import './reminders.css'

const leadDayOptions = Array.from({ length: 15 }, (_, days) => days)

type ReminderSettingsFormProps = {
  leadDays: number
  undatedCount: number
  notificationState: NotificationState
  isSaving: boolean
  onSaveLeadDays: (leadDays: number) => void
  onToggleNotifications: () => void
}

const notificationHelp: Record<NotificationState, string> = {
  unsupported: 'This browser cannot show notifications here. This list still shows every reminder.',
  blocked: 'Notifications are blocked in your browser settings. This list still shows every reminder.',
  off: 'Get a notification on this device while Catatouille is open in a tab.',
  on: 'Shown on this device while Catatouille is open in a tab, once per item and date.',
}

export function ReminderSettingsForm({
  leadDays,
  undatedCount,
  notificationState,
  isSaving,
  onSaveLeadDays,
  onToggleNotifications,
}: ReminderSettingsFormProps) {
  return (
    <div className="reminder-settings">
      <label className="reminder-lead">
        Remind me
        <select
          value={leadDays}
          disabled={isSaving}
          onChange={(event) => onSaveLeadDays(Number(event.target.value))}
        >
          {leadDayOptions.map((days) => (
            <option key={days} value={days}>
              {days === 0 ? 'On the day' : days === 1 ? '1 day before' : `${days} days before`}
            </option>
          ))}
        </select>
      </label>
      <label className="reminder-toggle">
        <input
          type="checkbox"
          checked={notificationState === 'on'}
          disabled={notificationState === 'unsupported' || notificationState === 'blocked'}
          aria-describedby="notification-help"
          onChange={onToggleNotifications}
        />
        Browser notifications
      </label>
      <p id="notification-help" role="status">{notificationHelp[notificationState]}</p>
      {undatedCount > 0 && (
        <p>
          {undatedCount === 1 ? '1 item has' : `${undatedCount} items have`} no use-by date, so no reminder.
        </p>
      )}
    </div>
  )
}
