import type { MealLog, PlanMeal } from './db'
import { optionKcal } from './plan'

// Regras do dia (FR-5 a FR-8): quais Refeições valem no dia, o status de cada
// uma, a Próxima refeição, as calorias e a Adesão. Funções puras, com testes.

export type MealStatus = 'done' | 'skipped' | 'late' | 'upcoming'

export interface DayMeal {
  meal: PlanMeal
  log: MealLog | null
  status: MealStatus
  plannedKcal: number | null // da Opção 1
  kcal: number | null // da Opção escolhida, quando feita
}

export interface DayModel {
  date: string
  meals: DayMeal[]
  next: DayMeal | null
  plannedKcal: number
  consumedKcal: number
  done: number
  skipped: number
  late: number
}

// 1 = segunda ... 7 = domingo, sem depender do fuso do aparelho
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = domingo
  return dow === 0 ? 7 : dow
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function localDate(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function localTime(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function mealsForDay(meals: PlanMeal[], date: string): PlanMeal[] {
  const wd = weekdayOf(date)
  return meals
    .filter((m) => !m.deleted_at && (!m.weekdays || m.weekdays.length === 0 || m.weekdays.includes(wd)))
    .sort((a, b) => a.time.localeCompare(b.time) || a.position - b.position)
}

// O Registro vale pelo mais recente da Refeição no dia (ignora removidos)
function logFor(logs: MealLog[], mealId: string, date: string): MealLog | null {
  const mine = logs.filter((l) => l.plan_meal_id === mealId && l.logged_on === date && !l.deleted_at)
  if (mine.length === 0) return null
  return mine.reduce((a, b) => (a.logged_at >= b.logged_at ? a : b))
}

// today/now: o dia e o horário locais de agora. Dias passados não têm
// Próxima refeição; neles, o que não foi registrado aparece como atrasado.
// startsOn: dia em que o plano começou; antes dele o dia fica vazio.
export function buildDay(
  meals: PlanMeal[],
  logs: MealLog[],
  date: string,
  today: string,
  now: string,
  startsOn?: string | null,
): DayModel {
  const valid = startsOn && date < startsOn ? [] : mealsForDay(meals, date)
  const list: DayMeal[] = valid.map((meal) => {
    const log = logFor(logs, meal.id, date)
    const first = meal.options[0]
    const plannedKcal = first ? optionKcal(first) : null
    let status: MealStatus
    if (log) status = log.status
    else if (date < today || (date === today && meal.time < now)) status = 'late'
    else status = 'upcoming'
    return { meal, log, status, plannedKcal, kcal: log?.status === 'done' ? log.kcal : null }
  })

  // Próxima refeição: a primeira sem Registro a partir de agora; se todas já
  // passaram, a última atrasada (ainda dá para registrar)
  let next: DayMeal | null = null
  if (date === today) {
    next = list.find((m) => m.status === 'upcoming') ?? [...list].reverse().find((m) => m.status === 'late') ?? null
  }

  return {
    date,
    meals: list,
    next,
    plannedKcal: list.reduce((s, m) => s + (m.plannedKcal ?? 0), 0),
    consumedKcal: list.reduce((s, m) => s + (m.kcal ?? 0), 0),
    done: list.filter((m) => m.status === 'done').length,
    skipped: list.filter((m) => m.status === 'skipped').length,
    late: list.filter((m) => m.status === 'late').length,
  }
}

// Adesão (FR-9): Refeições feitas sobre as que já deviam ter acontecido
export function adherence(day: Pick<DayModel, 'done' | 'skipped' | 'late'>): number | null {
  const due = day.done + day.skipped + day.late
  return due === 0 ? null : day.done / due
}

export function weekAdherence(meals: PlanMeal[], logs: MealLog[], today: string, now: string, startsOn?: string | null, days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1)
    const d = buildDay(meals, logs, date, today, now, startsOn)
    return { date, done: d.done, due: d.done + d.skipped + d.late, total: d.meals.length }
  })
}

// "em 1 h 20 min", "agora", "há 15 min"
// Dia local de início do plano, a partir do created_at (ISO)
export function planStart(createdAt: string | null | undefined): string | null {
  return createdAt ? localDate(new Date(createdAt)) : null
}

// "em 1 h 20 min", "agora", "há 15 min"
export function relativeTime(target: string, now: string): string {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const diff = toMin(target) - toMin(now)
  const fmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`)
  if (diff === 0) return 'agora'
  return diff > 0 ? `em ${fmt(diff)}` : `há ${fmt(-diff)}`
}
