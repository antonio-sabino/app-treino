import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Card, Input, Label, SectionHeader } from '../components/ui'
import { db } from '../lib/db'

// Receitas do Plano (FR-11): lista com busca e a ficha de cada uma.
export default function Recipes() {
  const recipes = useLiveQuery(async () => (await db.recipes.toArray()).filter((r) => !r.deleted_at), [])
  const [q, setQ] = useState('')
  if (recipes === undefined) return null

  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const shown = recipes
    .filter((r) => !q || norm(`${r.name} ${r.ingredients.join(' ')} ${r.meal_hint ?? ''}`).includes(norm(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <h1 className="text-6xl">Receitas</h1>
      {recipes.length === 0 ? (
        <Card className="text-sm text-muted">
          As receitas do seu plano aparecem aqui depois da importação. Se o plano da nutricionista trouxer receitas, o Prompt-modelo
          já pede para a IA incluí-las.
        </Card>
      ) : (
        <>
          <Input type="search" placeholder="Buscar por nome ou ingrediente" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="space-y-2">
            {shown.map((r) => (
              <li key={r.id}>
                <Link to={`/receitas/${r.id}`} className="block rounded-lg border border-line bg-surface p-3">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-xs text-muted">
                    {[r.meal_hint, r.prep_minutes ? `${r.prep_minutes} min` : null, r.kcal ? `${r.kcal} kcal` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-sm text-muted">Nada encontrado para “{q}”.</p>}
        </>
      )}
    </main>
  )
}

export function RecipeDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const recipe = useLiveQuery(() => db.recipes.get(id ?? ''), [id])
  if (recipe === undefined) return null

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-16 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <button onClick={() => navigate(-1)} className="text-sm font-bold uppercase tracking-wider text-muted">
        ‹ Voltar
      </button>
      <h1 className="text-5xl leading-none">{recipe.name}</h1>
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Tempo', recipe.prep_minutes ? `${recipe.prep_minutes} min` : '—'],
          ['Rende', recipe.servings ? `${recipe.servings} porç.` : '—'],
          ['Energia', recipe.kcal ? `${recipe.kcal} kcal` : '—'],
        ].map(([l, v]) => (
          <Card key={l} className="p-3">
            <Label className="text-muted">{l}</Label>
            <p className="mt-1 font-display text-xl font-bold">{v}</p>
          </Card>
        ))}
      </div>
      <section className="space-y-2">
        <SectionHeader title="Ingredientes" />
        <Card>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {recipe.ingredients.map((i, k) => (
              <li key={k}>{i}</li>
            ))}
          </ul>
        </Card>
      </section>
      <section className="space-y-2">
        <SectionHeader title="Modo de preparo" />
        <ol className="space-y-2">
          {recipe.steps.map((s, k) => (
            <li key={k} className="flex gap-3 rounded-lg border border-line bg-surface p-3 text-sm">
              <span className="font-display text-2xl font-bold leading-none text-lilac-strong">{k + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </section>
      {recipe.notes && <p className="text-sm text-muted">{recipe.notes}</p>}
    </main>
  )
}
