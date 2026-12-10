import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it } from 'vitest'
import { db, saveLocal } from './db'
import { pullChanges, pushOutbox } from './sync'

// Supabase de mentira, em memória: upsert por chave e leitura incremental por updated_at
function fakeSupabase(rejectIds: string[] = []) {
  const tables: Record<string, Map<string, Record<string, unknown>>> = {}
  const t = (name: string) => (tables[name] ??= new Map())
  const client = {
    from(name: string) {
      return {
        async upsert(rows: Record<string, unknown> | Record<string, unknown>[], opts: { onConflict: string }) {
          const list = Array.isArray(rows) ? rows : [rows]
          if (list.some((r) => rejectIds.includes(String(r.id)))) return { error: { message: 'recusada' } }
          list.forEach((r) => t(name).set(String(r[opts.onConflict]), r))
          return { error: null }
        },
        select() {
          let since = ''
          const q = {
            gt(_col: string, v: string) {
              since = v
              return q
            },
            order() {
              return q
            },
            async range(a: number, b: number) {
              const rows = [...t(name).values()]
                .filter((r) => String(r.updated_at) > since)
                .sort((x, y) => (String(x.updated_at) < String(y.updated_at) ? -1 : 1))
              return { data: rows.slice(a, b + 1), error: null }
            },
          }
          return q
        },
      }
    },
  }
  return { client: client as unknown as SupabaseClient, tables: t }
}

const exercise = (id: string, name: string) => ({
  id,
  owner_id: 'u1',
  plan_id: null,
  name,
  servings: 1,
  kcal: 300,
  prep_minutes: 10,
  ingredients: ['1 ovo'],
  steps: ['Misture.'],
  meal_hint: null,
  notes: null,
  deleted_at: null,
})

afterEach(async () => {
  await Promise.all(db.tables.map((tb) => tb.clear()))
  globalThis.localStorage?.clear()
})

describe('sincronização', () => {
  it('envia a fila para o Supabase e esvazia a fila', async () => {
    const { client, tables } = fakeSupabase()
    await saveLocal('recipes', exercise('e1', 'Panqueca de banana'))
    const res = await pushOutbox(client)
    expect(res).toEqual({ pushed: 1, failed: 0 })
    expect(tables('recipes').get('e1')?.name).toBe('Panqueca de banana')
    expect(await db.outbox.count()).toBe(0)
  })

  it('uma linha recusada fica na fila sem travar as outras', async () => {
    const { client, tables } = fakeSupabase(['ruim'])
    await saveLocal('recipes', exercise('boa', 'Omelete'))
    await saveLocal('recipes', exercise('ruim', 'Crepioca'))
    const res = await pushOutbox(client)
    expect(res.failed).toBe(1)
    expect(tables('recipes').has('boa')).toBe(true)
    expect((await db.outbox.toArray()).map((e) => e.row_id)).toEqual(['ruim'])
  })

  it('puxa as receitas do servidor para o aparelho', async () => {
    const { client, tables } = fakeSupabase()
    tables('recipes').set('g1', { ...exercise('g1', 'Salada de grão-de-bico'), updated_at: '2026-10-19T00:00:00Z' })
    const pulled = await pullChanges(client, 'u1')
    expect(pulled).toBe(1)
    expect((await db.recipes.get('g1'))?.name).toBe('Salada de grão-de-bico')
  })

  it('não sobrescreve uma edição local que ainda não subiu', async () => {
    const { client, tables } = fakeSupabase()
    await saveLocal('recipes', exercise('e1', 'Nome novo no aparelho'))
    tables('recipes').set('e1', { ...exercise('e1', 'Nome velho no servidor'), updated_at: '2026-10-19T00:00:00Z' })
    await pullChanges(client, 'u1')
    expect((await db.recipes.get('e1'))?.name).toBe('Nome novo no aparelho')
  })
})
