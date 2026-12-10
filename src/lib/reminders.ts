import { supabase } from './supabase'

// Lembretes (FR-10): notificação push no horário de cada Refeição, mesmo com o
// app fechado. Quem envia é a Edge Function meal-reminders, chamada a cada
// minuto pelo pg_cron do Supabase. Aqui o aparelho só se inscreve.
// No iPhone, só funciona com o app instalado na Tela de Início (iOS 16.4+).

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/meal-reminders`

export type ReminderState =
  | 'unsupported' // navegador sem push
  | 'needs-install' // iPhone no Safari: precisa instalar na Tela de Início
  | 'denied' // a pessoa bloqueou as notificações
  | 'off'
  | 'on'

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

export async function reminderState(): Promise<ReminderState> {
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  let bin = ''
  new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Precisa ser chamada a partir de um toque (exigência do iOS para pedir permissão)
export async function enableReminders(ownerId: string): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Permissão de notificação negada.')

  const res = await fetch(FUNCTION_URL)
  if (!res.ok) throw new Error('A função de Lembretes ainda não está publicada no Supabase.')
  const { publicKey } = (await res.json()) as { publicKey: string }

  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }))

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      owner_id: ownerId,
      endpoint: sub.endpoint,
      p256dh: bytesToBase64Url(sub.getKey('p256dh')),
      auth: bytesToBase64Url(sub.getKey('auth')),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw new Error('Não foi possível salvar a inscrição. Confira a internet.')
}

export async function disableReminders(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

// Manda uma notificação de teste para os aparelhos inscritos da pessoa
export async function sendTestReminder(): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ test: true }),
  })
  if (!res.ok) throw new Error('O teste falhou. Confira se a função está publicada.')
}
