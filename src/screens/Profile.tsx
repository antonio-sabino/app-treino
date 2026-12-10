import { useEffect, useMemo, useState } from 'react'
import { signOut, useAuth } from '../lib/auth'
import { addDays, planStart, weekAdherence } from '../lib/day'
import { disableReminders, enableReminders, reminderState, sendTestReminder, type ReminderState } from '../lib/reminders'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { useActivePlan, useLogs, useNow } from '../lib/useDiet'
import ProfileView from './ProfileView'

export default function Profile() {
  const { session } = useAuth()
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [reminders, setReminders] = useState<ReminderState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const data = useActivePlan()
  const { today, time } = useNow()
  const logs = useLogs(addDays(today, -6), today)
  const week = useMemo(
    () => weekAdherence(data?.meals ?? [], logs, today, time, planStart(data?.plan?.created_at)),
    [data, logs, today, time],
  )

  useEffect(() => {
    reminderState().then(setReminders)
  }, [])

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      setMessage(ok)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Algo deu errado.')
    } finally {
      setReminders(await reminderState())
      setBusy(false)
    }
  }

  return (
    <ProfileView
      email={session?.user.email ?? ''}
      theme={theme}
      onThemeChange={(t) => {
        setTheme(t)
        setThemeState(t)
      }}
      week={week}
      reminders={reminders}
      reminderMessage={message}
      busy={busy}
      onEnableReminders={() => run(() => enableReminders(session!.user.id), 'Lembretes ligados neste aparelho.')}
      onDisableReminders={() => run(disableReminders, 'Lembretes desligados neste aparelho.')}
      onTestReminder={() => run(sendTestReminder, 'Teste enviado. A notificação deve chegar em instantes.')}
      onSignOut={signOut}
    />
  )
}
