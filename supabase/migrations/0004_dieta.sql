-- Tönus Dieta · 0004: Plano alimentar, Registros, Receitas e Lembretes
-- Rode no SQL Editor do Supabase depois da 0003.
-- As tabelas de treino das migrations anteriores ficam intactas (não são mais usadas).
--
-- Toda tabela tem owner_id e Row Level Security: cada pessoa só vê o que é seu.

-- ---------------------------------------------------------------------------
-- Plano alimentar
-- ---------------------------------------------------------------------------
create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  kcal_target integer,
  notes text,
  substitution_groups jsonb not null default '[]', -- Lista de substituições por grupo
  source text not null default 'ai_import' check (source in ('ai_import', 'manual')),
  raw jsonb, -- JSON original importado
  is_active boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index meal_plans_updated_idx on public.meal_plans (owner_id, updated_at);

-- Refeições do Plano; options = alternativas da refeição inteira, com itens e substituições
create table public.plan_meals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.meal_plans (id) on delete cascade,
  position integer not null,
  name text not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), -- horário local
  weekdays smallint[], -- 1 = segunda ... 7 = domingo; null = todo dia
  notes text,
  options jsonb not null,
  remind boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index plan_meals_plan_idx on public.plan_meals (plan_id);
create index plan_meals_updated_idx on public.plan_meals (owner_id, updated_at);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid references public.meal_plans (id) on delete set null,
  name text not null,
  servings numeric(5, 1),
  kcal integer,
  prep_minutes integer,
  ingredients jsonb not null default '[]',
  steps jsonb not null default '[]',
  meal_hint text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index recipes_updated_idx on public.recipes (owner_id, updated_at);

-- Registro de cada Refeição num dia: feita ou pulada, com a Opção e as trocas usadas
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  plan_meal_id uuid not null references public.plan_meals (id) on delete cascade,
  logged_on date not null,
  status text not null check (status in ('done', 'skipped')),
  option_index integer not null default 0,
  swaps jsonb not null default '[]',
  kcal integer,
  photo_path text, -- {owner_id}/{id}.jpg no bucket privado meal-photos
  notes text,
  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index meal_logs_meal_day_idx on public.meal_logs (plan_meal_id, logged_on);
create index meal_logs_updated_idx on public.meal_logs (owner_id, updated_at);

create trigger meal_plans_touch before update on public.meal_plans
  for each row execute function public.touch_updated_at();
create trigger plan_meals_touch before update on public.plan_meals
  for each row execute function public.touch_updated_at();
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();
create trigger meal_logs_touch before update on public.meal_logs
  for each row execute function public.touch_updated_at();

alter table public.meal_plans enable row level security;
alter table public.plan_meals enable row level security;
alter table public.recipes enable row level security;
alter table public.meal_logs enable row level security;

create policy "dono" on public.meal_plans
  for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono" on public.plan_meals
  for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono" on public.recipes
  for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono" on public.meal_logs
  for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Fotos do prato: bucket privado (pasta = id da pessoa)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('meal-photos', 'meal-photos', false)
on conflict (id) do nothing;

create policy "fotos de refeição próprias" on storage.objects
  for all to authenticated
  using (bucket_id = 'meal-photos'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'meal-photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Lembretes (push)
-- ---------------------------------------------------------------------------
-- Um aparelho inscrito por linha; timezone define o "horário local" da Refeição
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "dono" on public.push_subscriptions
  for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Lembretes já enviados: um por Refeição por dia. Só a Edge Function (service role) acessa.
create table public.push_log (
  plan_meal_id uuid not null references public.plan_meals (id) on delete cascade,
  sent_on date not null,
  sent_at timestamptz not null default now(),
  primary key (plan_meal_id, sent_on)
);
alter table public.push_log enable row level security; -- sem policies: fechada para o app

-- Chaves VAPID e o segredo do cron, criados pela própria Edge Function / por esta migration.
-- Sem policies: só a service role lê.
create table public.app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;

insert into public.app_secrets (name, value)
values ('cron_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;
