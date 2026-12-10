import { describe, expect, it } from 'vitest'
import { EXAMPLE_PLAN, PLAN_PROMPT, optionKcal, parsePlanText } from './plan'

describe('importação do Plano alimentar', () => {
  it('aceita a resposta inteira da IA, com texto e bloco ```json', () => {
    const text = `Claro! Aqui está:\n\n\`\`\`json\n${JSON.stringify(EXAMPLE_PLAN)}\n\`\`\`\nQualquer dúvida, me chame.`
    const res = parsePlanText(text)
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.plan.meals[0].options).toHaveLength(2)
  })

  it('recusa horário fora do formato e diz onde está o erro', () => {
    const bad = { ...EXAMPLE_PLAN, meals: [{ ...EXAMPLE_PLAN.meals[0], time: '7h30' }] }
    const res = parsePlanText(JSON.stringify(bad))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.errors[0]).toContain('meals › 0 › time')
  })

  it('avisa quando não há JSON', () => {
    expect(parsePlanText('oi').ok).toBe(false)
  })

  it('kcal da Opção: a informada ou a soma dos itens', () => {
    expect(optionKcal({ kcal: 300, items: [] as never })).toBe(300)
    expect(
      optionKcal({
        kcal: null,
        items: [
          { food: 'a', kcal: 100 },
          { food: 'b', kcal: 50 },
        ],
      }),
    ).toBe(150)
  })

  it('o Prompt-modelo traz o exemplo no formato aceito', () => {
    const json = PLAN_PROMPT.slice(PLAN_PROMPT.indexOf('{'), PLAN_PROMPT.lastIndexOf('}') + 1)
    expect(parsePlanText(json).ok).toBe(true)
  })
})
