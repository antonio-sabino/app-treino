import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Label, SectionHeader, Tag, TextButton, Toggle } from '../components/ui'
import type { PlanMeal } from '../lib/db'
import { optionKcal } from '../lib/plan'
import { changeMealTime, setMealReminder } from '../lib/planActions'
import { useActivePlan } from '../lib/useDiet'

const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

// Aba Plano: Refeições do Plano ativo, horário e Lembrete de cada uma, e a
// Lista de substituições por grupo.
export default function Plan() {
  const data = useActivePlan()
  if (data === undefined) return null
  const { plan, meals } = data
  const sorted = [...meals].sort((a, b) => a.time.localeCompare(b.time) || a.position - b.position)

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header>
        <h1 className="text-6xl">Plano</h1>
      </header>

      {!plan ? (
        <Card tone="inverse" className="space-y-3 p-5">
          <h2 className="text-3xl">Nenhum plano ainda</h2>
          <p className="text-sm opacity-80">Importe o plano da sua nutricionista para ver as refeições, as trocas e as receitas.</p>
          <Link to="/plano/importar" className="block">
            <Button>Importar plano</Button>
          </Link>
        </Card>
      ) : (
        <>
          <Card className="space-y-2">
            <Label className="text-muted">Plano ativo</Label>
            <h2 className="text-3xl leading-none">{plan.name}</h2>
            <p className="text-sm text-muted">
              {meals.length} refeições
              {plan.kcal_target ? ` · meta de ${plan.kcal_target.toLocaleString('pt-BR')} kcal` : ''}
            </p>
            {plan.notes && <p className="text-sm">{plan.notes}</p>}
          </Card>

          <section className="space-y-2 pt-2">
            <SectionHeader title="Refeições" />
            <p className="text-xs text-muted">Ajuste o horário se a sua rotina mudar. O Lembrete chega nesse horário.</p>
            <ul className="space-y-2">
              {sorted.map((m) => (
                <li key={m.id}>
                  <MealCard meal={m} />
                </li>
              ))}
            </ul>
          </section>

          {plan.substitution_groups.length > 0 && (
            <section className="space-y-2 pt-2">
              <SectionHeader title="Lista de substituições" />
              {plan.substitution_groups.map((g, i) => (
                <Card key={i}>
                  <h3 className="text-xl">{g.name}</h3>
                  {g.note && <p className="text-xs text-muted">{g.note}</p>}
                  <ul className="mt-2 divide-y divide-line">
                    {g.items.map((s, k) => (
                      <li key={k} className="flex justify-between gap-3 py-2 text-sm">
                        <span className="font-semibold">{s.food}</span>
                        <span className="text-right text-muted">{s.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </section>
          )}

          <Link to="/plano/importar" className="block pt-2">
            <Button variant="secondary" size="md">
              Importar novo plano
            </Button>
          </Link>
        </>
      )}
    </main>
  )
}

function MealCard({ meal }: { meal: PlanMeal }) {
  const [open, setOpen] = useState(false)
  const first = meal.options[0]
  const kcal = optionKcal(first)
  const days = meal.weekdays?.length ? meal.weekdays.map((d) => WEEKDAYS[d - 1]).join(', ') : null

  return (
    <Card className="p-3">
      <div className="flex items-center gap-3">
        <input
          type="time"
          aria-label={`Horário de ${meal.name}`}
          value={meal.time}
          onChange={(e) => e.target.value && changeMealTime(meal, e.target.value)}
          className="w-[6.5rem] shrink-0 rounded-md border border-line bg-surface-2 px-1 py-1 font-display text-xl font-bold"
        />
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)}>
          <span className="block truncate font-semibold">{meal.name}</span>
          <span className="block truncate text-xs text-muted">
            {kcal != null && `${kcal} kcal`}
            {meal.options.length > 1 && ` · ${meal.options.length} opções`}
            {days && ` · só ${days}`}
          </span>
        </button>
        <Toggle checked={meal.remind} onChange={(v) => setMealReminder(meal, v)} label={`Lembrete de ${meal.name}`} />
      </div>

      {open && (
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          {meal.options.map((o, i) => (
            <div key={i}>
              <div className="flex items-center gap-2">
                <Tag tone={i === 0 ? 'ink' : 'muted'}>{o.label || `Opção ${i + 1}`}</Tag>
                {optionKcal(o) != null && <span className="text-xs text-muted">{optionKcal(o)} kcal</span>}
              </div>
              <ul className="mt-1 space-y-1 text-sm">
                {o.items.map((it, k) => (
                  <li key={k}>
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold">{it.food}</span>
                      <span className="text-right text-muted">{it.quantity}</span>
                    </div>
                    {it.substitutions?.length ? (
                      <p className="text-xs text-muted">
                        ou {it.substitutions.map((s) => `${s.food}${s.quantity ? ` (${s.quantity})` : ''}`).join(' · ')}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {meal.notes && <p className="text-xs text-muted">{meal.notes}</p>}
          <TextButton onClick={() => setOpen(false)}>Fechar</TextButton>
        </div>
      )}
    </Card>
  )
}
