import { describe, expect, it } from 'vitest'
import type { MealLog, PlanMeal } from './db'
import { adherence, buildDay, relativeTime, weekAdherence, weekdayOf } from './day'

const meal = (id: string, time: string, kcal: number, extra: Partial<PlanMeal> = {}): PlanMeal => ({
  id,
  owner_id: 'u1',
  plan_id: 'p1',
  position: 0,
  name: id,
  time,
  weekdays: null,
  notes: null,
  remind: true,
  updated_at: '',
  options: [
    { label: 'Opção 1', kcal, items: [{ food: 'x', quantity: null, kcal: null, substitutions: null, recipe: null }] },
    { label: 'Opção 2', kcal: kcal + 100, items: [{ food: 'y', quantity: null, kcal: null, substitutions: null, recipe: null }] },
  ],
  ...extra,
})

const log = (mealId: string, date: string, status: 'done' | 'skipped', kcal: number | null, at = '2026-12-07T10:00:00Z'): MealLog => ({
  id: `${mealId}-${at}`,
  owner_id: 'u1',
  plan_meal_id: mealId,
  logged_on: date,
  status,
  option_index: 0,
  swaps: [],
  kcal,
  photo_path: null,
  notes: null,
  logged_at: at,
  updated_at: '',
})

const meals = [meal('cafe', '07:30', 450), meal('almoco', '12:30', 700), meal('jantar', '19:30', 600)]

describe('dia do Plano alimentar', () => {
  it('soma as calorias planejadas do dia', () => {
    const d = buildDay(meals, [], '2026-12-07', '2026-12-07', '06:00')
    expect(d.plannedKcal).toBe(1750)
    expect(d.next?.meal.id).toBe('cafe')
  })

  it('Próxima refeição é a primeira sem Registro a partir de agora; as que passaram ficam atrasadas', () => {
    const d = buildDay(meals, [log('cafe', '2026-12-07', 'done', 450)], '2026-12-07', '2026-12-07', '13:00')
    expect(d.meals.map((m) => m.status)).toEqual(['done', 'late', 'upcoming'])
    expect(d.next?.meal.id).toBe('jantar')
    expect(d.consumedKcal).toBe(450)
  })

  it('trocar de Opção muda as calorias consumidas; pulada não conta', () => {
    const d = buildDay(
      meals,
      [log('cafe', '2026-12-07', 'done', 550), log('almoco', '2026-12-07', 'skipped', null)],
      '2026-12-07',
      '2026-12-07',
      '14:00',
    )
    expect(d.consumedKcal).toBe(550)
    expect(adherence(d)).toBe(0.5)
  })

  it('o Registro mais recente vale', () => {
    const logs = [
      log('cafe', '2026-12-07', 'skipped', null, '2026-12-07T08:00:00Z'),
      log('cafe', '2026-12-07', 'done', 450, '2026-12-07T09:00:00Z'),
    ]
    const d = buildDay(meals, logs, '2026-12-07', '2026-12-07', '09:00')
    expect(d.meals[0].status).toBe('done')
  })

  it('refeição só de fim de semana aparece só no sábado e no domingo', () => {
    const brunch = meal('brunch', '10:00', 500, { weekdays: [6, 7] })
    expect(weekdayOf('2026-12-12')).toBe(6) // sábado
    expect(buildDay([brunch], [], '2026-12-12', '2026-12-12', '08:00').meals).toHaveLength(1)
    expect(buildDay([brunch], [], '2026-12-07', '2026-12-07', '08:00').meals).toHaveLength(0)
  })

  it('dia passado não tem Próxima refeição', () => {
    const d = buildDay(meals, [], '2026-12-06', '2026-12-07', '08:00')
    expect(d.next).toBeNull()
    expect(d.late).toBe(3)
  })

  it('dias antes do início do plano ficam vazios e não contam na Adesão', () => {
    const d = buildDay(meals, [], '2026-12-06', '2026-12-07', '08:00', '2026-12-07')
    expect(d.meals).toHaveLength(0)
    const week = weekAdherence(meals, [], '2026-12-07', '13:00', '2026-12-07')
    expect(week.reduce((s, w) => s + w.due, 0)).toBe(2) // só café e almoço de hoje já passaram
  })

  it('tempo relativo', () => {
    expect(relativeTime('12:30', '11:10')).toBe('em 1 h 20 min')
    expect(relativeTime('12:30', '12:45')).toBe('há 15 min')
    expect(relativeTime('12:30', '12:30')).toBe('agora')
  })
})
