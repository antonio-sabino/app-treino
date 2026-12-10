// Tönus Dieta · Edge Function meal-reminders (Lembretes de Refeição)
//
// GET  → devolve a chave pública VAPID (cria o par na primeira chamada)
// POST com x-cron-secret → rodada do cron (a cada minuto): envia o push das
//        Refeições cujo horário local chegou nos últimos 15 min e que ainda não
//        têm Registro nem Lembrete enviado hoje
// POST com Authorization do usuário e {"test": true} → notificação de teste
//
// Publicar: Supabase → Edge Functions → Deploy a new function → nome
// "meal-reminders", colar este arquivo, e DESLIGAR "Verify JWT" nas configurações
// da função (a proteção é o x-cron-secret e o token do usuário, conferidos aqui).

import { createClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const WINDOW_MIN = 15

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function b64url(bytes: Uint8Array): string {
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function secret(name: string): Promise<string | null> {
  const { data } = await admin.from('app_secrets').select('value').eq('name', name).maybeSingle()
  return data?.value ?? null
}

// Par de chaves VAPID: gerado uma vez e guardado em app_secrets
async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pub = await secret('vapid_public')
  const priv = await secret('vapid_private')
  if (pub && priv) return { publicKey: pub, privateKey: priv }

  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const keys = { publicKey: b64url(raw), privateKey: jwk.d! }
  // ignoreDuplicates: se duas chamadas gerarem ao mesmo tempo, vale a primeira
  await admin.from('app_secrets').upsert(
    [
      { name: 'vapid_public', value: keys.publicKey },
      { name: 'vapid_private', value: keys.privateKey },
    ],
    { onConflict: 'name', ignoreDuplicates: true },
  )
  return { publicKey: (await secret('vapid_public'))!, privateKey: (await secret('vapid_private'))! }
}

interface Sub {
  id: string
  owner_id: string
  endpoint: string
  p256dh: string
  auth: string
  timezone: string
}

async function send(subs: Sub[], payload: Record<string, unknown>) {
  const { publicKey, privateKey } = await vapidKeys()
  webpush.setVapidDetails('mailto:lembretes@tonus.app', publicKey, privateKey)
  let sent = 0
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 30, urgency: 'high' },
      )
      sent++
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode
      // Inscrição expirada ou removida no aparelho: apaga
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push falhou', code, err)
    }
  }
  return sent
}

// Data, hora e dia da semana (1 = segunda) no fuso da pessoa
function localNow(tz: string, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  const weekday = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[parts.weekday as string]!
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday }
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

interface Meal {
  id: string
  owner_id: string
  name: string
  time: string
  weekdays: number[] | null
  options: { kcal?: number | null; items: { food: string }[] }[]
}

function body(meal: Meal): string {
  const opt = meal.options[0]
  const foods = (opt?.items ?? []).map((i) => i.food)
  const list = foods.length > 3 ? `${foods.slice(0, 3).join(', ')} e mais ${foods.length - 3}` : foods.join(', ')
  return opt?.kcal ? `${list} · ${opt.kcal} kcal` : list
}

async function tick() {
  const { data: subs } = await admin.from('push_subscriptions').select('*')
  if (!subs?.length) return { sent: 0 }

  const byOwner = new Map<string, Sub[]>()
  for (const s of subs as Sub[]) byOwner.set(s.owner_id, [...(byOwner.get(s.owner_id) ?? []), s])

  let sent = 0
  for (const [ownerId, ownerSubs] of byOwner) {
    const { data: plans } = await admin
      .from('meal_plans')
      .select('id')
      .eq('owner_id', ownerId)
      .eq('is_active', true)
      .is('deleted_at', null)
    const planIds = (plans ?? []).map((p) => p.id)
    if (!planIds.length) continue

    const { data: meals } = await admin
      .from('plan_meals')
      .select('id, owner_id, name, time, weekdays, options')
      .in('plan_id', planIds)
      .eq('remind', true)
      .is('deleted_at', null)

    const now = localNow(ownerSubs[0].timezone)
    const due = ((meals ?? []) as Meal[]).filter((m) => {
      const diff = now.minutes - toMin(m.time)
      const today = !m.weekdays?.length || m.weekdays.includes(now.weekday)
      return today && diff >= 0 && diff < WINDOW_MIN
    })

    for (const meal of due) {
      const { data: logged } = await admin
        .from('meal_logs')
        .select('id')
        .eq('plan_meal_id', meal.id)
        .eq('logged_on', now.date)
        .is('deleted_at', null)
        .limit(1)
      if (logged?.length) continue

      // Marca antes de enviar: uma rodada paralela não manda de novo
      const { error } = await admin.from('push_log').insert({ plan_meal_id: meal.id, sent_on: now.date })
      if (error) continue // já enviado hoje

      sent += await send(ownerSubs, {
        title: `${meal.name} · ${meal.time}`,
        body: body(meal),
        tag: `refeicao-${meal.id}`,
        url: `/?refeicao=${meal.id}`,
      })
    }
  }
  return { sent }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    if (req.method === 'GET') {
      const { publicKey } = await vapidKeys()
      return json({ publicKey })
    }

    if (req.method === 'POST') {
      const cronHeader = req.headers.get('x-cron-secret')
      if (cronHeader) {
        if (cronHeader !== (await secret('cron_secret'))) return json({ error: 'segredo inválido' }, 401)
        return json(await tick())
      }

      // Teste pedido pelo app: confere o token do usuário
      const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      const { data: user } = await admin.auth.getUser(token)
      if (!user?.user) return json({ error: 'não autenticado' }, 401)
      const { data: subs } = await admin.from('push_subscriptions').select('*').eq('owner_id', user.user.id)
      const sent = await send((subs ?? []) as Sub[], {
        title: 'Lembretes ativos',
        body: 'Você vai receber um aviso no horário de cada refeição.',
        tag: 'teste',
        url: '/',
      })
      return json({ sent })
    }

    return json({ error: 'método não suportado' }, 405)
  } catch (err) {
    console.error(err)
    return json({ error: String(err) }, 500)
  }
})
