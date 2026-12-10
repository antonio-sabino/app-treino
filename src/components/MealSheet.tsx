import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Sheet from './Sheet'
import { Button, Label, Tag, TextButton } from './ui'
import type { LoggedSwap, Recipe } from '../lib/db'
import type { DayMeal } from '../lib/day'
import { optionKcal } from '../lib/plan'
import { clearLog, logMeal } from '../lib/planActions'
import { compressPhoto, photoPath, photoUrl, storePhoto } from '../lib/photos'
import { supabase } from '../lib/supabase'

// Detalhe e Registro de uma Refeição: escolher a Opção, trocar itens pela
// substituição usada, foto do prato, feita ou pulada (FR-6, FR-7).
export default function MealSheet({
  ownerId,
  date,
  item,
  recipes,
  onClose,
}: {
  ownerId: string
  date: string
  item: DayMeal
  recipes: Recipe[]
  onClose: () => void
}) {
  const { meal, log } = item
  const [optionIndex, setOptionIndex] = useState(log?.status === 'done' ? log.option_index : 0)
  const [swaps, setSwaps] = useState<LoggedSwap[]>(log?.status === 'done' ? log.swaps : [])
  const [openItem, setOpenItem] = useState<number | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const opt = meal.options[optionIndex] ?? meal.options[0]
  const kcal = optionKcal(opt)

  useEffect(() => {
    let url: string | null = null
    if (log) {
      photoUrl(supabase, log.id, log.photo_path).then((u) => {
        url = u
        setPhoto(u)
      })
    }
    return () => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    }
  }, [log?.id, log?.photo_path])

  const recipeFor = (name: string | null | undefined) =>
    name ? recipes.find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()) : undefined

  function chooseOption(i: number) {
    setOptionIndex(i)
    setSwaps([])
    setOpenItem(null)
  }

  function chooseSwap(itemIndex: number, food: string | null, quantity: string | null) {
    setSwaps((prev) => {
      const rest = prev.filter((s) => s.item_index !== itemIndex)
      return food ? [...rest, { item_index: itemIndex, food, quantity }] : rest
    })
    setOpenItem(null)
  }

  async function register(status: 'done' | 'skipped') {
    setBusy(true)
    try {
      await logMeal({ ownerId, meal, date, status, optionIndex, swaps, existing: log })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function addPhoto(file: File) {
    setBusy(true)
    try {
      const blob = await compressPhoto(file)
      // Foto implica Refeição feita: registra (ou atualiza) e guarda a foto
      const id = log?.id ?? crypto.randomUUID()
      await storePhoto(id, blob)
      await logMeal({ ownerId, meal, date, status: 'done', optionIndex, swaps, existing: log, id, photoPath: photoPath(ownerId, id) })
      setPhoto(URL.createObjectURL(blob))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={meal.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm text-muted">
          <span className="font-display text-2xl font-bold text-ink">{meal.time}</span>
          {kcal != null && <span>· {kcal} kcal</span>}
          {log && <Tag tone={log.status === 'done' ? 'lime' : 'muted'}>{log.status === 'done' ? 'Feita' : 'Pulada'}</Tag>}
        </div>

        {meal.options.length > 1 && (
          <div role="radiogroup" aria-label="Opção" className="flex gap-1 overflow-x-auto rounded-md bg-surface-2 p-1">
            {meal.options.map((o, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={i === optionIndex}
                onClick={() => chooseOption(i)}
                className={`h-10 shrink-0 grow rounded-sm px-3 font-display text-base font-bold uppercase tracking-wide ${
                  i === optionIndex ? 'bg-inverse text-on-inverse' : 'text-muted'
                }`}
              >
                {o.label || `Opção ${i + 1}`}
              </button>
            ))}
          </div>
        )}

        <ul className="divide-y divide-line rounded-lg border border-line">
          {opt.items.map((it, i) => {
            const swap = swaps.find((s) => s.item_index === i)
            const recipe = recipeFor(it.recipe)
            const subs = it.substitutions ?? []
            return (
              <li key={i} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {swap ? (
                      <>
                        <p className="font-semibold">{swap.food}</p>
                        <p className="text-xs text-muted">
                          {swap.quantity} · no lugar de <span className="line-through">{it.food}</span>
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold">{it.food}</p>
                        <p className="text-xs text-muted">
                          {it.quantity}
                          {it.kcal != null && ` · ${it.kcal} kcal`}
                        </p>
                      </>
                    )}
                    {recipe && (
                      <Link to={`/receitas/${recipe.id}`} className="mt-1 inline-block text-xs font-semibold text-lilac-strong">
                        Ver receita →
                      </Link>
                    )}
                  </div>
                  {subs.length > 0 && (
                    <TextButton onClick={() => setOpenItem(openItem === i ? null : i)}>
                      {openItem === i ? 'Fechar' : `Trocar (${subs.length})`}
                    </TextButton>
                  )}
                </div>
                {openItem === i && (
                  <ul className="mt-2 space-y-1">
                    {[{ food: it.food, quantity: it.quantity ?? null, original: true }, ...subs.map((s) => ({ food: s.food, quantity: s.quantity ?? null, original: false }))].map(
                      (s, k) => {
                        const active = s.original ? !swap : swap?.food === s.food
                        return (
                          <li key={k}>
                            <button
                              onClick={() => chooseSwap(i, s.original ? null : s.food, s.quantity)}
                              className={`flex w-full justify-between gap-3 rounded-md px-3 py-2 text-left text-sm ${
                                active ? 'bg-lime text-on-lime' : 'bg-surface-2'
                              }`}
                            >
                              <span className="font-semibold">
                                {s.food}
                                {s.original && <span className="font-normal opacity-70"> (do plano)</span>}
                              </span>
                              <span className="opacity-75">{s.quantity}</span>
                            </button>
                          </li>
                        )
                      },
                    )}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>

        {meal.notes && <p className="text-sm text-muted">{meal.notes}</p>}

        <div>
          <Label className="mb-2 text-muted">Foto do prato</Label>
          {photo ? (
            <button onClick={() => fileRef.current?.click()} className="block w-full">
              <img src={photo} alt={`Foto de ${meal.name}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
            </button>
          ) : (
            <Button variant="secondary" size="md" onClick={() => fileRef.current?.click()} disabled={busy}>
              Tirar foto
            </Button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) addPhoto(f)
              e.target.value = ''
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="secondary" onClick={() => register('skipped')} disabled={busy}>
            Pulei
          </Button>
          <Button onClick={() => register('done')} disabled={busy}>
            {log?.status === 'done' ? 'Salvar' : 'Comi'}
          </Button>
        </div>
        {log && (
          <TextButton
            className="block w-full text-center"
            onClick={async () => {
              await clearLog(log)
              onClose()
            }}
          >
            Desfazer Registro
          </TextButton>
        )}
      </div>
    </Sheet>
  )
}
