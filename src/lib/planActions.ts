import { db, saveLocal, type LogStatus, type LoggedSwap, type MealLog, type MealPlan, type PlanMeal, type Recipe } from './db'
import { optionKcal, type PlanImport } from './plan'

// Escritas do domínio. Tudo passa por saveLocal: Dexie primeiro, Supabase depois.

// Importa o Plano e o torna o ativo; o anterior fica arquivado (FR-3)
export async function importPlan(ownerId: string, plan: PlanImport): Promise<string> {
  const now = new Date().toISOString()
  const planId = crypto.randomUUID()

  const previous = (await db.meal_plans.toArray()).filter((p) => p.is_active && !p.deleted_at)
  if (previous.length) {
    await saveLocal(
      'meal_plans',
      previous.map(({ updated_at: _u, ...p }) => ({ ...p, is_active: false, archived_at: now })),
    )
  }

  const row: Omit<MealPlan, 'updated_at'> = {
    id: planId,
    owner_id: ownerId,
    name: plan.name,
    kcal_target: plan.kcal_target ?? null,
    notes: plan.notes ?? null,
    substitution_groups: plan.substitution_groups ?? [],
    source: 'ai_import',
    raw: plan,
    is_active: true,
    archived_at: null,
    created_at: now,
    deleted_at: null,
  }
  await saveLocal('meal_plans', row)

  const meals: Omit<PlanMeal, 'updated_at'>[] = plan.meals.map((m, i) => ({
    id: crypto.randomUUID(),
    owner_id: ownerId,
    plan_id: planId,
    position: i,
    name: m.name,
    time: m.time,
    weekdays: m.weekdays && m.weekdays.length ? m.weekdays : null,
    notes: m.notes ?? null,
    options: m.options,
    remind: true,
    deleted_at: null,
  }))
  await saveLocal('plan_meals', meals)

  const recipes: Omit<Recipe, 'updated_at'>[] = (plan.recipes ?? []).map((r) => ({
    id: crypto.randomUUID(),
    owner_id: ownerId,
    plan_id: planId,
    name: r.name,
    servings: r.servings ?? null,
    kcal: r.kcal ?? null,
    prep_minutes: r.prep_minutes ?? null,
    ingredients: r.ingredients,
    steps: r.steps,
    meal_hint: r.meal_hint ?? null,
    notes: r.notes ?? null,
    deleted_at: null,
  }))
  if (recipes.length) await saveLocal('recipes', recipes)

  return planId
}

export async function setMealReminder(meal: PlanMeal, remind: boolean) {
  const { updated_at: _u, ...rest } = meal
  await saveLocal('plan_meals', { ...rest, remind })
}

export async function changeMealTime(meal: PlanMeal, time: string) {
  const { updated_at: _u, ...rest } = meal
  await saveLocal('plan_meals', { ...rest, time })
}

// Registra a Refeição no dia (FR-6). Um Registro por Refeição por dia: se já
// existe, é atualizado no lugar.
export async function logMeal(args: {
  ownerId: string
  meal: PlanMeal
  date: string
  status: LogStatus
  optionIndex?: number
  swaps?: LoggedSwap[]
  existing?: MealLog | null
  id?: string
  photoPath?: string | null
}): Promise<MealLog> {
  const { ownerId, meal, date, status, optionIndex = 0, swaps = [], existing } = args
  const opt = meal.options[optionIndex] ?? meal.options[0]
  const row: Omit<MealLog, 'updated_at'> = {
    id: existing?.id ?? args.id ?? crypto.randomUUID(),
    owner_id: ownerId,
    plan_meal_id: meal.id,
    logged_on: date,
    status,
    option_index: status === 'done' ? optionIndex : 0,
    swaps: status === 'done' ? swaps : [],
    kcal: status === 'done' && opt ? optionKcal(opt) : null,
    photo_path: args.photoPath !== undefined ? args.photoPath : (existing?.photo_path ?? null),
    notes: existing?.notes ?? null,
    logged_at: new Date().toISOString(),
    deleted_at: null,
  }
  await saveLocal('meal_logs', row)
  return { ...row, updated_at: new Date().toISOString() }
}

// Desfaz o Registro: a Refeição volta a ficar pendente
export async function clearLog(log: MealLog) {
  const { updated_at: _u, ...rest } = log
  await saveLocal('meal_logs', { ...rest, deleted_at: new Date().toISOString() })
}
