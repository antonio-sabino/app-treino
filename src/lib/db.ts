import Dexie, { type EntityTable } from 'dexie'
import type { MealOption, SubstitutionGroup } from './plan'

// Banco local (IndexedDB). Todo Registro vai primeiro para cá e sincroniza
// com o Supabase quando há rede. Os campos seguem os nomes das colunas em
// supabase/migrations para a sincronização ser 1:1.

// Campos de controle locais, presentes em toda linha sincronizável
interface Syncable {
  id: string // uuid gerado no app (crypto.randomUUID), igual ao do Postgres
  owner_id: string
  updated_at: string
  deleted_at?: string | null // remoção lógica, para a exclusão chegar ao Supabase
}

export interface MealPlan extends Syncable {
  name: string
  kcal_target: number | null
  notes: string | null
  substitution_groups: SubstitutionGroup[]
  source: 'ai_import' | 'manual'
  raw: unknown // JSON original importado
  is_active: boolean
  archived_at: string | null
  created_at?: string // início do plano: dias antes dele não contam na Adesão
}

export interface PlanMeal extends Syncable {
  plan_id: string
  position: number
  name: string
  time: string // HH:MM, horário local do Lembrete
  weekdays: number[] | null // 1 = segunda ... 7 = domingo; null = todo dia
  notes: string | null
  options: MealOption[]
  remind: boolean
}

export interface Recipe extends Syncable {
  plan_id: string | null
  name: string
  servings: number | null
  kcal: number | null
  prep_minutes: number | null
  ingredients: string[]
  steps: string[]
  meal_hint: string | null
  notes: string | null
}

export type LogStatus = 'done' | 'skipped'

// Troca feita num item: item_index da Opção escolhida → alimento usado
export interface LoggedSwap {
  item_index: number
  food: string
  quantity: string | null
}

// Registro de uma Refeição num dia: feita ou pulada
export interface MealLog extends Syncable {
  plan_meal_id: string
  logged_on: string // AAAA-MM-DD, dia local
  status: LogStatus
  option_index: number
  swaps: LoggedSwap[]
  kcal: number | null
  photo_path: string | null // {owner_id}/{id}.jpg no bucket privado meal-photos
  notes: string | null
  logged_at: string
}

// Foto ainda não enviada (ou guardada para abrir sem internet)
export interface LocalPhoto {
  log_id: string
  blob: Blob
  uploaded: boolean
}

// Fila de envio: cada escrita local entra aqui até o Supabase confirmar
export interface OutboxEntry {
  seq?: number
  table: SyncedTable
  row_id: string
  queued_at: string
}

export type SyncedTable = 'meal_plans' | 'plan_meals' | 'recipes' | 'meal_logs'

export class DietDB extends Dexie {
  meal_plans!: EntityTable<MealPlan, 'id'>
  plan_meals!: EntityTable<PlanMeal, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  meal_logs!: EntityTable<MealLog, 'id'>
  photos!: EntityTable<LocalPhoto, 'log_id'>
  outbox!: EntityTable<OutboxEntry, 'seq'>

  constructor(name = 'dieta') {
    super(name)
    // Só campos indexados aqui; o resto da linha é guardado igual.
    this.version(1).stores({
      meal_plans: 'id, owner_id, is_active',
      plan_meals: 'id, plan_id',
      recipes: 'id, plan_id, name',
      meal_logs: 'id, logged_on, plan_meal_id, [plan_meal_id+logged_on]',
      photos: 'log_id, uploaded',
      outbox: '++seq, table, row_id',
    })
  }
}

export const db = new DietDB()

export const LOCAL_WRITE_EVENT = 'dieta:local-write'

interface RowByTable {
  meal_plans: MealPlan
  plan_meals: PlanMeal
  recipes: Recipe
  meal_logs: MealLog
}

export type NewRow<T extends SyncedTable> = Omit<RowByTable[T], 'updated_at'>

// Grava linhas e as coloca na fila de sincronização, numa só transação.
export async function saveLocal<T extends SyncedTable>(table: T, rows: NewRow<T> | NewRow<T>[]): Promise<void> {
  const list = Array.isArray(rows) ? rows : [rows]
  const now = new Date().toISOString()
  await db.transaction('rw', db[table], db.outbox, async () => {
    for (const row of list) {
      await (db[table] as Dexie.Table).put({ ...row, updated_at: now })
      await db.outbox.add({ table, row_id: row.id, queued_at: now })
    }
  })
  // Avisa a sincronização de que há algo novo na fila
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOCAL_WRITE_EVENT))
}
