import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, Card, Label, Stat, Tag } from '../components/ui'
import MealSheet from '../components/MealSheet'
import { useAuth } from '../lib/auth'
import { addDays, adherence, buildDay, planStart, relativeTime, type DayMeal, type MealStatus } from '../lib/day'
import { useActivePlan, useLogs, useNow } from '../lib/useDiet'

const statusTag: Record<MealStatus, { label: string; tone: 'lime' | 'muted' | 'danger' | 'ink' } | null> = {
  done: { label: 'Feita', tone: 'lime' },
  skipped: { label: 'Pulada', tone: 'muted' },
  late: { label: 'Atrasada', tone: 'danger' },
  upcoming: null,
}

function dayTitle(date: string, today: string) {
  if (date === today) return 'Hoje'
  if (date === addDays(today, -1)) return 'Ontem'
  if (date === addDays(today, 1)) return 'Amanhã'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' })
}

function dayKicker(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Today() {
  const { session } = useAuth()
  const ownerId = session?.user.id ?? ''
  const data = useActivePlan()
  const { today, time } = useNow()
  const [params, setParams] = useSearchParams()
  const date = params.get('dia') ?? today
  const logs = useLogs(date, date)

  const day = useMemo(
    () =>
      buildDay(data?.meals ?? [], logs, date, today, time, planStart(data?.plan?.created_at)),
    [data, logs, date, today, time],
  )
  const openId = params.get('refeicao')
  const open = day.meals.find((m) => m.meal.id === openId) ?? null

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: key === 'refeicao' && value === null })
  }
  const goDay = (delta: number) => {
    const next = addDays(date, delta)
    setParam('dia', next === today ? null : next)
  }

  if (data === undefined) return null

  const target = data.plan?.kcal_target ?? day.plannedKcal
  const pct = target ? Math.min(1, day.consumedKcal / target) : 0
  const adh = adherence(day)

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted first-letter:uppercase">{dayKicker(date)}</p>
          <h1 className="text-6xl leading-none first-letter:uppercase">{dayTitle(date, today)}</h1>
        </div>
        <div className="flex shrink-0 gap-1">
          <button aria-label="Dia anterior" onClick={() => goDay(-1)} className="h-11 w-11 rounded-md border border-line bg-surface text-xl font-bold">
            ‹
          </button>
          <button aria-label="Próximo dia" onClick={() => goDay(1)} className="h-11 w-11 rounded-md border border-line bg-surface text-xl font-bold">
            ›
          </button>
        </div>
      </header>

      {!data.plan ? (
        <Card tone="inverse" className="space-y-3 p-5">
          <h2 className="text-3xl">Comece pelo seu Plano alimentar</h2>
          <p className="text-sm opacity-80">
            Leve o plano da sua nutricionista para uma IA com o nosso Prompt-modelo e cole a resposta aqui. Em um minuto, suas
            refeições aparecem com horário e lembrete.
          </p>
          <Link to="/plano/importar" className="block">
            <Button>Importar plano</Button>
          </Link>
        </Card>
      ) : (
        <>
          <Card tone="inverse" className="p-5">
            <div className="flex items-end justify-between">
              <Stat label="Consumido" value={day.consumedKcal.toLocaleString('pt-BR')} unit="kcal" />
              <div className="text-right">
                <Label className="opacity-70">Meta</Label>
                <p className="mt-1 font-display text-2xl font-bold leading-none">{target.toLocaleString('pt-BR')} kcal</p>
              </div>
            </div>
            <div className="mt-4 h-2 rounded-sm bg-white/15">
              <div className="h-2 rounded-sm bg-lime" style={{ width: `${pct * 100}%` }} />
            </div>
            <p className="mt-3 text-sm opacity-80">
              {day.done} de {day.meals.length} refeições feitas
              {adh !== null && ` · Adesão ${Math.round(adh * 100)}%`}
            </p>
          </Card>

          {day.next && <NextMeal item={day.next} now={time} onOpen={() => setParam('refeicao', day.next!.meal.id)} />}

          <section className="space-y-2 pt-2">
            <h2 className="text-2xl">Refeições</h2>
            {day.meals.length === 0 && <Card className="text-sm text-muted">Nenhuma refeição neste dia.</Card>}
            <ul className="space-y-2">
              {day.meals.map((m) => (
                <li key={m.meal.id}>
                  <MealRow item={m} onOpen={() => setParam('refeicao', m.meal.id)} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {open && (
        <MealSheet
          ownerId={ownerId}
          date={date}
          item={open}
          recipes={data.recipes}
          onClose={() => setParam('refeicao', null)}
        />
      )}
    </main>
  )
}

function NextMeal({ item, now, onOpen }: { item: DayMeal; now: string; onOpen: () => void }) {
  const opt = item.meal.options[0]
  return (
    <Card tone="lime" className="p-5">
      <div className="flex items-center justify-between">
        <Label>Próxima refeição</Label>
        <Label>{relativeTime(item.meal.time, now)}</Label>
      </div>
      <p className="mt-2 font-display text-5xl font-extrabold uppercase leading-none">{item.meal.time}</p>
      <h2 className="mt-1 text-3xl">{item.meal.name}</h2>
      <ul className="mt-3 space-y-1 text-sm">
        {opt.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3">
            <span className="font-semibold">{i.food}</span>
            <span className="text-right opacity-75">{i.quantity}</span>
          </li>
        ))}
      </ul>
      <Button variant="dark" size="md" className="mt-4" onClick={onOpen}>
        Registrar
      </Button>
    </Card>
  )
}

function MealRow({ item, onOpen }: { item: DayMeal; onOpen: () => void }) {
  const tag = statusTag[item.status]
  const kcal = item.status === 'done' ? item.kcal : item.plannedKcal
  const first = item.meal.options[0]
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
      <span className="w-14 shrink-0 font-display text-2xl font-bold">{item.meal.time}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{item.meal.name}</span>
        <span className="block truncate text-xs text-muted">
          {first.items.map((i) => i.food).join(', ')}
          {item.meal.options.length > 1 && ` · ${item.meal.options.length} opções`}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {tag && <Tag tone={tag.tone}>{tag.label}</Tag>}
        {kcal != null && <span className="text-xs text-muted">{kcal} kcal</span>}
      </span>
    </button>
  )
}
