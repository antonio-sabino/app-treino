import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { DietDB, db, saveLocal } from './db'

afterEach(async () => {
  await db.delete()
  await db.open()
})

describe('Dexie local', () => {
  it('abre com as tabelas do app de dieta', async () => {
    const local = new DietDB('teste-tabelas')
    await local.open()
    expect(local.tables.map((t) => t.name).sort()).toEqual(['meal_logs', 'meal_plans', 'outbox', 'photos', 'plan_meals', 'recipes'])
    await local.delete()
  })

  it('saveLocal grava o Registro e o coloca na fila de sincronização', async () => {
    const id = crypto.randomUUID()
    await saveLocal('meal_logs', {
      id,
      owner_id: 'u1',
      plan_meal_id: 'm1',
      logged_on: '2026-12-07',
      status: 'done',
      option_index: 0,
      swaps: [],
      kcal: 450,
      photo_path: null,
      notes: null,
      logged_at: '2026-12-07T10:00:00.000Z',
      deleted_at: null,
    })
    const saved = await db.meal_logs.get(id)
    expect(saved?.kcal).toBe(450)
    expect(saved?.updated_at).toBeTruthy()
    const queued = await db.outbox.toArray()
    expect(queued).toHaveLength(1)
    expect(queued[0]).toMatchObject({ table: 'meal_logs', row_id: id })
  })
})
