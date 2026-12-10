import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from './db'
import { localDate, localTime } from './day'

// Plano ativo e suas Refeições/Receitas, direto do Dexie (reage a cada escrita)
export function useActivePlan() {
  return useLiveQuery(async () => {
    const plan = (await db.meal_plans.toArray()).find((p) => p.is_active && !p.deleted_at) ?? null
    if (!plan) return { plan: null, meals: [], recipes: [] }
    const meals = (await db.plan_meals.where('plan_id').equals(plan.id).toArray()).filter((m) => !m.deleted_at)
    const recipes = (await db.recipes.toArray()).filter((r) => !r.deleted_at)
    return { plan, meals, recipes }
  }, [])
}

export function useLogs(from: string, to: string) {
  return useLiveQuery(() => db.meal_logs.where('logged_on').between(from, to, true, true).toArray(), [from, to]) ?? []
}

// Relógio local que atualiza a cada 30 s (para Próxima refeição e atrasos)
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000)
    const onVisible = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return { today: localDate(now), time: localTime(now) }
}
