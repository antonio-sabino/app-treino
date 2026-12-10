import { Button, Card, Label, SectionHeader, TextButton } from '../components/ui'
import type { ReminderState } from '../lib/reminders'
import type { Theme } from '../lib/theme'

// Aba Perfil, só apresentação.

const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const reminderText: Record<ReminderState, string> = {
  'needs-install':
    'No iPhone, os Lembretes só funcionam com o app na Tela de Início: no Safari, toque em Compartilhar › Adicionar à Tela de Início e abra por lá.',
  unsupported: 'Este navegador não recebe notificações push.',
  denied: 'As notificações estão bloqueadas. Libere em Ajustes › Notificações › Tönus e volte aqui.',
  off: 'Receba um aviso no horário de cada refeição, mesmo com o app fechado.',
  on: 'Ligados neste aparelho. Você recebe um aviso no horário de cada refeição ainda não registrada.',
}

export default function ProfileView({
  email,
  theme,
  onThemeChange,
  week,
  reminders,
  reminderMessage,
  busy,
  onEnableReminders,
  onDisableReminders,
  onTestReminder,
  onSignOut,
}: {
  email: string
  theme: Theme
  onThemeChange: (theme: Theme) => void
  week: { date: string; done: number; due: number; total: number }[]
  reminders: ReminderState | null
  reminderMessage: string | null
  busy: boolean
  onEnableReminders: () => void
  onDisableReminders: () => void
  onTestReminder: () => void
  onSignOut?: () => void
}) {
  const done = week.reduce((s, d) => s + d.done, 0)
  const due = week.reduce((s, d) => s + d.due, 0)

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header>
        <h1 className="text-6xl">Perfil</h1>
      </header>

      <Card className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-lime font-display text-3xl font-extrabold uppercase text-on-lime">
          {email.slice(0, 1)}
        </div>
        <div className="min-w-0">
          <Label className="text-muted">Conta</Label>
          <p className="truncate font-semibold">{email}</p>
        </div>
      </Card>

      <section className="space-y-2 pt-2">
        <SectionHeader title="Adesão da semana" />
        <Card>
          <p className="font-display text-4xl font-bold leading-none">
            {due ? Math.round((done / due) * 100) : 0}%
            <span className="ml-2 text-base font-semibold text-muted">
              {done} de {due} refeições
            </span>
          </p>
          <div className="mt-4 grid grid-cols-7 gap-2">
            {week.map((d) => {
              const [y, m, dd] = d.date.split('-').map(Number)
              const wd = WEEKDAY[new Date(y, m - 1, dd).getDay()]
              const pct = d.total ? d.done / d.total : 0
              return (
                <div key={d.date} className="flex flex-col items-center gap-1">
                  <div className="flex h-20 w-full items-end rounded-sm bg-surface-2">
                    <div className="w-full rounded-sm bg-lime" style={{ height: `${pct * 100}%` }} />
                  </div>
                  <span className="text-[11px] font-semibold uppercase text-muted">{wd}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </section>

      <section className="space-y-2 pt-2">
        <SectionHeader title="Lembretes" />
        <Card className="space-y-3">
          <p className="text-sm">{reminders ? reminderText[reminders] : 'Verificando…'}</p>
          {reminders === 'off' && (
            <Button size="md" onClick={onEnableReminders} disabled={busy}>
              Ligar Lembretes
            </Button>
          )}
          {reminders === 'on' && (
            <div className="flex items-center justify-between">
              <TextButton onClick={onTestReminder} disabled={busy}>
                Enviar teste
              </TextButton>
              <TextButton onClick={onDisableReminders} disabled={busy}>
                Desligar
              </TextButton>
            </div>
          )}
          {reminderMessage && <p className="text-xs text-muted">{reminderMessage}</p>}
          <p className="text-xs text-muted">Para mudar o horário ou silenciar uma refeição, use a aba Plano.</p>
        </Card>
      </section>

      <section className="space-y-2 pt-2">
        <SectionHeader title="Aparência" />
        <Card>
          <div role="radiogroup" aria-label="Tema" className="grid grid-cols-2 gap-1 rounded-md bg-surface-2 p-1">
            {(['light', 'dark'] as const).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={theme === t}
                onClick={() => onThemeChange(t)}
                className={`h-11 rounded-sm font-display text-lg font-bold uppercase tracking-wide ${
                  theme === t ? 'bg-inverse text-on-inverse' : 'text-muted'
                }`}
              >
                {t === 'light' ? 'Claro' : 'Escuro'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Vale só para este aparelho.</p>
        </Card>
      </section>

      <Button variant="secondary" size="md" onClick={onSignOut} disabled={!onSignOut}>
        Sair
      </Button>
    </main>
  )
}
