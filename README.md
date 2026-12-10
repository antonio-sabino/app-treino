# Tönus Dieta

App pessoal para seguir o Plano alimentar da nutricionista: importa o plano por IA, avisa no horário de cada refeição, mostra trocas e receitas e registra o dia com um toque (feita, pulada, foto do prato).

PWA instalável no iPhone, custo zero (React + Vite + Supabase + Vercel). Nasceu do Tönus (app de treino), aproveitando login, sincronização offline e visual.

## Rodar

```bash
npm install
npm run dev    # servidor local
npm run build  # build de produção (PWA em dist/)
npm test       # testes (Vitest)
```

Variáveis: copie `.env.example` para `.env.local` com a URL e a anon key do Supabase.

## Ligar os Lembretes (uma vez)

1. **SQL Editor do Supabase:** rode `supabase/migrations/0004_dieta.sql`.
2. **Edge Functions → Deploy a new function → Via Editor:** nome `meal-reminders`, cole o conteúdo de `supabase/functions/meal-reminders/index.ts` e publique. Nos detalhes da função, desligue **Verify JWT** (a função confere o segredo do cron e o token do usuário por conta própria).
3. **SQL Editor:** rode `supabase/migrations/0005_lembretes_cron.sql` (agenda a função a cada minuto).
4. **iPhone:** abra o app pela Tela de Início (Safari → Compartilhar → Adicionar à Tela de Início), vá em **Perfil → Ligar Lembretes**, permita as notificações e toque em **Enviar teste**.

## Documentação

| Documento | O que tem |
| --- | --- |
| [docs/prd/prd-app-dieta.md](docs/prd/prd-app-dieta.md) | PRD: visão, jornadas, glossário, requisitos, arquitetura |
| [supabase/migrations/](supabase/migrations/) | Schema do banco com Row Level Security (0001–0003 são do app de treino e ficam sem uso) |
| [supabase/functions/meal-reminders/](supabase/functions/meal-reminders/) | Edge Function dos Lembretes |
| [CLAUDE.md](CLAUDE.md) | Contexto e regras para agentes de IA que trabalham neste repositório |
