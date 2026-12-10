# PRD — Tönus Dieta *(nome provisório)*

> Substitui o PRD do app de treino (dez/2026). O histórico do PRD antigo fica no git.

## 1. Visão

App pessoal para **seguir o Plano alimentar da nutricionista** sem digitar alimento por alimento e sem pagar versão premium de app de calorias. O plano entra uma vez (importado por IA), e o app avisa no horário de cada Refeição, mostra as trocas permitidas e as Receitas, e registra o que foi feito com um toque.

PWA instalável no iPhone, custo zero (React + Vite + Supabase + Vercel), reaproveitando a infraestrutura do Tönus (login por código, sincronização offline, identidade visual).

## 2. Usuário e jornadas

Uso pessoal do Ingrid. Jornadas:

- **UJ-1 Importar o plano:** recebe o PDF da nutricionista → copia o Prompt-modelo → cola numa IA junto com o PDF → cola a resposta no app → confere a prévia → salva.
- **UJ-2 Seguir o dia:** recebe a notificação "Almoço · 12:30" → abre o app na Refeição → escolhe a Opção, troca o arroz pela quinoa → tira a foto → "Comi".
- **UJ-3 Consultar trocas e receitas:** abre a Lista de substituições ou uma Receita para decidir o que preparar.
- **UJ-4 Ver a semana:** confere a Adesão dos últimos 7 dias no Perfil.

## 3. Glossário

| Termo | Definição |
| --- | --- |
| **Plano alimentar** (Plano) | Conjunto de Refeições, Lista de substituições e Receitas passado pela nutricionista. Só um fica ativo; importar outro arquiva o anterior. |
| **Refeição** | Uma refeição do dia, com nome, horário (HH:MM local) e dias da semana em que vale. |
| **Opção** | Alternativa para a Refeição inteira ("Opção 1", "Opção 2"). A Opção 1 é a padrão. |
| **Item** | Alimento de uma Opção, com quantidade e kcal. |
| **Substituição** | Troca permitida para um Item ("Pão integral → Tapioca 40 g"). |
| **Lista de substituições** | Tabela de equivalências por grupo (carboidratos, proteínas...). |
| **Receita** | Ingredientes e modo de preparo; um Item pode apontar para ela. |
| **Registro** | Marca de uma Refeição num dia: feita (com Opção, trocas e foto) ou pulada. |
| **Lembrete** | Notificação push no horário da Refeição, enviada só se ela ainda não tem Registro. |
| **Adesão** | Refeições feitas ÷ Refeições que já deviam ter acontecido (feitas + puladas + atrasadas). |
| **Prompt-modelo** | Texto que o app fornece para a IA converter o plano no JSON aceito. |

## 4. Requisitos (MVP)

### 4.1 Importação do Plano
- **FR-1.** O JSON do Plano é validado por um schema Zod (`src/lib/plan.ts`); erros dizem o caminho do campo.
- **FR-2.** O app fornece o Prompt-modelo com o exemplo no formato aceito. O app não chama IA nenhuma (custo zero).
- **FR-3.** A importação mostra prévia (refeições, horários, kcal, grupos, receitas). Salvar torna o Plano ativo e arquiva o anterior; Registros antigos ficam.

### 4.2 Hoje
- **FR-4.** Hoje lista as Refeições do dia (respeitando os dias da semana) por horário, com status: feita, pulada, atrasada (horário passou sem Registro) ou pendente.
- **FR-5.** Próxima refeição: a primeira sem Registro a partir de agora; se todas já passaram, a última atrasada.
- **FR-6.** Registro em um toque ("Comi" / "Pulei"), com a Opção e as Substituições usadas. Um Registro por Refeição por dia; registrar de novo atualiza; dá para desfazer.
- **FR-7.** Foto do prato opcional, comprimida no aparelho e enviada ao bucket privado `meal-photos` quando há rede.
- **FR-8.** kcal do dia: consumido = soma das kcal da Opção escolhida nas Refeições feitas; puladas não contam. Meta = `kcal_target` do Plano ou a soma das Opções 1. *Teste:* café 450, almoço 700, jantar 600 → 1.750 kcal planejadas.
- **FR-9.** Adesão do dia e da semana. Dias antes do início do Plano não contam.

### 4.3 Lembretes
- **FR-10.** Notificação push no horário de cada Refeição com Lembrete ligado, mesmo com o app fechado, se ainda não houver Registro. No máximo uma por Refeição por dia. Toque abre a Refeição.
- **FR-12.** Na aba Plano, cada Refeição tem horário editável e Lembrete liga/desliga.

### 4.4 Trocas e Receitas
- **FR-11.** Aba Receitas com busca por nome ou ingrediente e ficha (tempo, porções, kcal, ingredientes, preparo).
- **FR-13.** Aba Plano mostra a Lista de substituições por grupo e as Opções/Substituições de cada Refeição.

### 4.5 Não-objetivos
- Sem diário de alimentos nem busca em base de alimentos; sem contagem de macros.
- Sem chamada direta a IA no MVP.
- Sem área da nutricionista (o plano entra pela importação).

## 5. Arquitetura

- **Front:** React + Vite + TypeScript + Tailwind, `vite-plugin-pwa` (service worker gerado + `public/push-sw.js` para push).
- **Local:** Dexie (`src/lib/db.ts`): `meal_plans`, `plan_meals`, `recipes`, `meal_logs`, `photos`, `outbox`. Escrita local primeiro, sincronização por outbox (`src/lib/sync.ts`).
- **Supabase:** migrations `0004_dieta.sql` (tabelas, RLS, bucket, inscrições push) e `0005_lembretes_cron.sql` (pg_cron a cada minuto).
- **Lembretes:** Edge Function `supabase/functions/meal-reminders`. Gera e guarda as chaves VAPID na primeira chamada (tabela `app_secrets`, fechada para o app). A cada minuto o cron chama a função, que, no fuso de cada aparelho, acha Refeições cujo horário chegou nos últimos 15 min, sem Registro e sem Lembrete enviado hoje (`push_log`), e envia o push.
- **iPhone:** push só com o app instalado na Tela de Início (iOS 16.4+) e permissão concedida a partir de um toque.

## 6. Privacidade

Row Level Security em toda tabela com `owner_id`. Fotos em bucket privado, pasta = id da pessoa. `push_log` e `app_secrets` sem policies (só a service role da Edge Function acessa).

## 7. Próximos passos

- Lista de mercado semanal a partir do Plano.
- Histórico de Planos (ver Registros de dias antigos com o Plano da época).
- Lembrete de água e de "antes da refeição" (X min antes).
- Editor manual de Refeições.
- Peso e medidas.
