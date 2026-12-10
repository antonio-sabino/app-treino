import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { buildDay } from './day'
import { db } from './db'
import { EXAMPLE_PLAN } from './plan'
import { clearLog, importPlan, logMeal } from './planActions'

afterEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('importar e registrar', () => {
  it('importar torna o plano novo ativo e arquiva o anterior', async () => {
    const first = await importPlan('u1', EXAMPLE_PLAN)
    const second = await importPlan('u1', { ...EXAMPLE_PLAN, name: 'Plano 2' })
    const plans = await db.meal_plans.toArray()
    expect(plans.find((p) => p.id === first)?.is_active).toBe(false)
    expect(plans.find((p) => p.id === first)?.archived_at).toBeTruthy()
    expect(plans.find((p) => p.id === second)?.is_active).toBe(true)
    expect(await db.recipes.count()).toBe(2)
  })

  it('Registro com a Opção 2 conta as calorias dela; desfazer volta a pendente', async () => {
    const planId = await importPlan('u1', EXAMPLE_PLAN)
    const meals = await db.plan_meals.where('plan_id').equals(planId).toArray()
    const log = await logMeal({ ownerId: 'u1', meal: meals[0], date: '2026-12-07', status: 'done', optionIndex: 1 })
    let day = buildDay(meals, await db.meal_logs.toArray(), '2026-12-07', '2026-12-07', '08:00')
    expect(day.consumedKcal).toBe(360)

    // Registrar de novo atualiza o mesmo Registro
    await logMeal({ ownerId: 'u1', meal: meals[0], date: '2026-12-07', status: 'skipped', existing: log })
    expect(await db.meal_logs.count()).toBe(1)

    await clearLog((await db.meal_logs.get(log.id))!)
    day = buildDay(meals, await db.meal_logs.toArray(), '2026-12-07', '2026-12-07', '07:00')
    expect(day.meals[0].status).toBe('upcoming')
  })
})
