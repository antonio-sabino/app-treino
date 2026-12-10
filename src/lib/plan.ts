import { z } from 'zod'

// Formato do Plano alimentar importado (FR-1). O mesmo schema valida a
// importação e é descrito no Prompt-modelo, para a IA responder já no formato.

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário no formato HH:MM, ex.: 07:30')

const swap = z.object({
  food: z.string().min(1),
  quantity: z.string().nullish(),
})

const item = z.object({
  food: z.string().min(1),
  quantity: z.string().nullish(),
  kcal: z.number().nonnegative().nullish(),
  substitutions: z.array(swap).nullish(),
  recipe: z.string().nullish(), // nome de uma Receita do plano
})

const option = z.object({
  label: z.string().nullish(),
  kcal: z.number().nonnegative().nullish(),
  items: z.array(item).min(1),
})

const meal = z.object({
  name: z.string().min(1),
  time,
  weekdays: z.array(z.number().int().min(1).max(7)).nullish(), // 1 = segunda ... 7 = domingo; vazio = todo dia
  notes: z.string().nullish(),
  options: z.array(option).min(1),
})

const substitutionGroup = z.object({
  name: z.string().min(1),
  note: z.string().nullish(),
  items: z.array(swap).min(1),
})

const recipe = z.object({
  name: z.string().min(1),
  servings: z.number().positive().nullish(),
  kcal: z.number().nonnegative().nullish(),
  prep_minutes: z.number().nonnegative().nullish(),
  ingredients: z.array(z.string()).min(1),
  steps: z.array(z.string()).min(1),
  meal_hint: z.string().nullish(),
  notes: z.string().nullish(),
})

export const planImportSchema = z.object({
  name: z.string().min(1),
  kcal_target: z.number().nonnegative().nullish(),
  notes: z.string().nullish(),
  meals: z.array(meal).min(1),
  substitution_groups: z.array(substitutionGroup).nullish(),
  recipes: z.array(recipe).nullish(),
})

export type PlanImport = z.infer<typeof planImportSchema>
export type MealImport = z.infer<typeof meal>
export type MealOption = z.infer<typeof option>
export type MealItem = z.infer<typeof item>
export type Swap = z.infer<typeof swap>
export type SubstitutionGroup = z.infer<typeof substitutionGroup>
export type RecipeImport = z.infer<typeof recipe>

export type ParseResult = { ok: true; plan: PlanImport } | { ok: false; errors: string[] }

// Aceita o JSON puro ou a resposta inteira da IA (com texto e bloco ```json em volta).
export function parsePlanText(text: string): ParseResult {
  const raw = extractJson(text)
  if (raw === null) return { ok: false, errors: ['Não achei um JSON no texto colado. Copie a resposta inteira da IA.'] }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ok: false, errors: ['O JSON está incompleto ou com erro de digitação. Peça para a IA gerar de novo.'] }
  }
  const res = planImportSchema.safeParse(data)
  if (!res.success) {
    return {
      ok: false,
      errors: res.error.issues.slice(0, 6).map((i) => `${i.path.join(' › ') || 'plano'}: ${i.message}`),
    }
  }
  return { ok: true, plan: res.data }
}

function extractJson(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1] : text
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  return body.slice(start, end + 1)
}

// kcal de uma Opção: a informada, ou a soma dos itens quando falta
export function optionKcal(opt: MealOption): number | null {
  if (opt.kcal != null) return opt.kcal
  const known = opt.items.filter((i) => i.kcal != null)
  if (known.length === 0) return null
  return known.reduce((s, i) => s + (i.kcal ?? 0), 0)
}

export const EXAMPLE_PLAN: PlanImport = {
  name: 'Plano da nutricionista — dezembro',
  kcal_target: 1800,
  notes: 'Beber 2,5 L de água por dia.',
  meals: [
    {
      name: 'Café da manhã',
      time: '07:30',
      weekdays: null,
      notes: null,
      options: [
        {
          label: 'Opção 1',
          kcal: 380,
          items: [
            {
              food: 'Pão integral',
              quantity: '2 fatias (50 g)',
              kcal: 130,
              substitutions: [{ food: 'Tapioca', quantity: '3 colheres de sopa (40 g)' }],
              recipe: null,
            },
            { food: 'Ovo mexido', quantity: '2 unidades', kcal: 150, substitutions: null, recipe: null },
            { food: 'Mamão', quantity: '1 fatia média (150 g)', kcal: 60, substitutions: null, recipe: null },
          ],
        },
        {
          label: 'Opção 2',
          kcal: 360,
          items: [
            { food: 'Panqueca de banana', quantity: '1 unidade', kcal: 360, substitutions: null, recipe: 'Panqueca de banana' },
          ],
        },
      ],
    },
  ],
  substitution_groups: [
    {
      name: 'Carboidratos',
      note: 'Cada linha equivale a 1 porção.',
      items: [
        { food: 'Arroz branco', quantity: '4 colheres de sopa (100 g)' },
        { food: 'Batata-doce', quantity: '150 g' },
      ],
    },
  ],
  recipes: [
    {
      name: 'Panqueca de banana',
      servings: 1,
      kcal: 360,
      prep_minutes: 10,
      ingredients: ['1 banana madura', '2 ovos', '2 colheres de sopa de aveia'],
      steps: ['Amasse a banana e misture com os ovos e a aveia.', 'Doure dos dois lados em frigideira antiaderente.'],
      meal_hint: 'Café da manhã',
      notes: null,
    },
  ],
}

// Prompt-modelo (FR-2): a pessoa cola junto o PDF ou o texto do plano da nutricionista.
export const PLAN_PROMPT = `Você vai converter um plano alimentar em JSON para um app.

Vou colar abaixo (ou anexar) o plano da minha nutricionista. Responda APENAS com um bloco \`\`\`json, sem comentários, seguindo exatamente este formato:

${JSON.stringify(EXAMPLE_PLAN, null, 2)}

Regras:
- "meals": uma entrada por refeição do dia, com "time" no formato HH:MM (24 h). Se o plano não disser o horário, sugira um horário comum para aquela refeição.
- "weekdays": null quando a refeição vale para todos os dias. Se valer só para alguns dias, use números de 1 (segunda) a 7 (domingo). Refeições diferentes no fim de semana viram entradas separadas.
- "options": cada opção é uma alternativa para a refeição inteira ("Opção 1", "Opção 2"...). Quando só existe uma, mande uma opção só.
- "substitutions" em cada item: as trocas que o plano permite para aquele alimento, com a quantidade.
- "kcal": copie as calorias do plano. Quando faltarem, estime por item e por opção.
- "substitution_groups": a lista de substituições por grupo (carboidratos, proteínas, frutas, gorduras...), se o plano tiver.
- "recipes": as receitas do plano, com ingredientes e modo de preparo. Em "recipe" de um item, use o nome exato da receita.
- Não invente alimentos que não estão no plano. Use null quando um campo não se aplica.

Plano:
`
