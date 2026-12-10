import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, Label, Textarea } from '../components/ui'
import { useAuth } from '../lib/auth'
import { PLAN_PROMPT, optionKcal, parsePlanText, type PlanImport } from '../lib/plan'
import { importPlan } from '../lib/planActions'

// Importação do Plano alimentar (FR-1 a FR-3): copiar o Prompt-modelo, levar
// para uma IA com o plano da nutricionista, colar a resposta, conferir e salvar.
export default function ImportPlan() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [preview, setPreview] = useState<PlanImport | null>(null)
  const [busy, setBusy] = useState(false)

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(PLAN_PROMPT)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setErrors(['Não consegui copiar. Toque e segure no texto do prompt para copiar.'])
    }
  }

  function check(value: string) {
    setText(value)
    setPreview(null)
    if (!value.trim()) return setErrors([])
    const res = parsePlanText(value)
    if (res.ok) {
      setErrors([])
      setPreview(res.plan)
    } else setErrors(res.errors)
  }

  async function save() {
    if (!preview || !session) return
    setBusy(true)
    try {
      await importPlan(session.user.id, preview)
      navigate('/', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-16 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <button onClick={() => navigate(-1)} className="text-sm font-bold uppercase tracking-wider text-muted">
        ‹ Voltar
      </button>
      <h1 className="text-5xl leading-none">Importar plano</h1>

      <Card className="space-y-3">
        <Label className="text-muted">Passo 1</Label>
        <p className="text-sm">
          Copie o Prompt-modelo e cole numa conversa nova do ChatGPT, Claude ou Gemini. Anexe o PDF (ou cole o texto) do plano da
          sua nutricionista e envie.
        </p>
        <Button variant="dark" size="md" onClick={copyPrompt}>
          {copied ? 'Copiado ✓' : 'Copiar Prompt-modelo'}
        </Button>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold">Ver o prompt</summary>
          <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-2">{PLAN_PROMPT}</pre>
        </details>
      </Card>

      <Card className="space-y-3">
        <Label className="text-muted">Passo 2</Label>
        <p className="text-sm">Copie a resposta inteira da IA e cole aqui, ou envie o arquivo .json.</p>
        <Textarea rows={7} placeholder="Cole aqui a resposta da IA" value={text} onChange={(e) => check(e.target.value)} />
        <label className="block text-center text-sm font-semibold text-lilac-strong">
          Enviar arquivo
          <input
            type="file"
            accept=".json,.txt,.md,application/json,text/plain"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) check(await f.text())
            }}
          />
        </label>
        {errors.length > 0 && (
          <ul className="space-y-1 rounded-md border border-danger p-3 text-sm text-danger">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
      </Card>

      {preview && (
        <Card tone="inverse" className="space-y-3 p-5">
          <Label className="opacity-70">Confira antes de salvar</Label>
          <h2 className="text-3xl leading-none">{preview.name}</h2>
          <ul className="divide-y divide-white/15 text-sm">
            {preview.meals.map((m, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <span className="w-12 font-display text-xl font-bold">{m.time}</span>
                <span className="flex-1">
                  {m.name}
                  {m.options.length > 1 && <span className="opacity-70"> · {m.options.length} opções</span>}
                </span>
                <span className="opacity-70">{optionKcal(m.options[0]) ?? '—'} kcal</span>
              </li>
            ))}
          </ul>
          <p className="text-xs opacity-70">
            {preview.substitution_groups?.length ?? 0} grupos de substituição · {preview.recipes?.length ?? 0} receitas
          </p>
          <Button onClick={save} disabled={busy}>
            Usar este plano
          </Button>
          <p className="text-xs opacity-70">O plano atual, se houver, fica arquivado. Seus Registros continuam salvos.</p>
        </Card>
      )}
    </main>
  )
}
