# CLAUDE.md — app-treino (agora Tönus Dieta)

## O projeto

PWA para seguir o Plano alimentar da nutricionista: importação do plano por IA (Prompt-modelo + JSON), Lembretes push no horário de cada Refeição, Registro em um toque (feita/pulada, Opção, Substituições, foto do prato), Lista de substituições, Receitas e Adesão. Nasceu do Tönus (app de treino); tudo de treino foi removido em dez/2026, e o repositório manteve o nome.

A fonte da verdade é o PRD: `docs/prd/prd-app-dieta.md`. Leia-o antes de qualquer tarefa de produto e use os termos do Glossário (§3) exatamente como estão (Plano alimentar, Refeição, Opção, Item, Substituição, Lista de substituições, Receita, Registro, Lembrete, Adesão, Prompt-modelo).

## Idioma e voz

- Conversa, documentação, textos da interface e mensagens de commit: português do Brasil.
- Nomes de código (tabelas, variáveis, componentes): inglês.
- Ao se referir ao dono do projeto, Ingrid, use pronomes masculinos (ele/dele), como no PRD.
- Textos da interface falam com pessoas de qualquer gênero: nada de adjetivos ou particípios flexionados para a pessoa. Ilustrações também sem marca de gênero.

## Stack

- React + Vite + TypeScript + Tailwind, `vite-plugin-pwa` (`public/push-sw.js` trata o push)
- Dados locais: Dexie (IndexedDB). Todo Registro vai primeiro para o Dexie e sincroniza com o Supabase quando há rede.
- Back-end: Supabase (Postgres + Auth por código + Storage privado + Edge Function `meal-reminders` + pg_cron). Schema em `supabase/migrations/`.
- Validação: Zod (o schema do Plano em `src/lib/plan.ts` também gera o exemplo do Prompt-modelo).
- Deploy: Vercel.
- Custo zero: não adicionar serviços pagos nem chamadas a APIs de IA no MVP.

## Regras de produto que não podem quebrar

- Regras do dia (status, Próxima refeição, kcal, Adesão) vivem em `src/lib/day.ts` e têm testes.
- kcal consumidas = soma das kcal da Opção escolhida nas Refeições feitas; puladas não contam.
- Um Registro por Refeição por dia; registrar de novo atualiza o mesmo.
- Lembrete só sai se a Refeição ainda não tem Registro, e no máximo um por Refeição por dia.
- Row Level Security em toda tabela nova. Fotos do prato e Registros nunca ficam acessíveis fora do próprio dono.
- Sem contador de macros nem diário de alimentos.

## Fluxo de trabalho 100% na nuvem

O projeto não roda no computador do Ingrid. Tudo vive no GitHub, Vercel e Supabase.

- Trabalho feito pelo Claude Code na web com este repositório. Ao fim de cada tarefa: commit em português e push para o GitHub.
- Não pedir para rodar comandos localmente nem para abrir `localhost`. Quem testa é o preview da Vercel no iPhone. Antes do push, rode `npm run build` e `npm test` na sessão.
- Segredos (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) ficam nas Environment Variables da Vercel. Nunca commitar `.env*`; manter um `.env.example` só com os nomes. As chaves VAPID dos Lembretes ficam na tabela `app_secrets` do Supabase, criadas pela própria Edge Function.
- Banco: migrations versionadas em `supabase/migrations/`; o Ingrid aplica cada nova pelo SQL Editor do Supabase. Ao criar uma migration, diga qual arquivo rodar.
- Edge Function: o Ingrid publica pelo painel do Supabase (Edge Functions → colar `supabase/functions/meal-reminders/index.ts`, Verify JWT desligado). Ao mudar a função, avise para publicar de novo.
- Branches: trabalhar na `main` com commits pequenos, a menos que o Ingrid peça uma branch ou PR.
