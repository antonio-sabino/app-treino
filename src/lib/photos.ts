import type { SupabaseClient } from '@supabase/supabase-js'
import { db } from './db'

// Foto do prato (FR-7): guardada no aparelho na hora e enviada ao bucket
// privado meal-photos quando há rede. Caminho: {owner_id}/{log_id}.jpg

export const PHOTO_BUCKET = 'meal-photos'
const MAX_SIDE = 1280

export function photoPath(ownerId: string, logId: string) {
  return `${ownerId}/${logId}.jpg`
}

// Reduz a foto da câmera (vários MB) para um JPEG leve
export async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.8),
  )
}

export async function storePhoto(logId: string, blob: Blob) {
  await db.photos.put({ log_id: logId, blob, uploaded: false })
}

// Envia as fotos pendentes; chamada pela sincronização
export async function uploadPendingPhotos(client: SupabaseClient, ownerId: string): Promise<number> {
  const pending = (await db.photos.toArray()).filter((p) => !p.uploaded)
  let sent = 0
  for (const p of pending) {
    const { error } = await client.storage
      .from(PHOTO_BUCKET)
      .upload(photoPath(ownerId, p.log_id), p.blob, { contentType: 'image/jpeg', upsert: true })
    if (!error) {
      await db.photos.update(p.log_id, { uploaded: true })
      sent++
    }
  }
  return sent
}

// URL para mostrar a foto: a cópia local, ou um link temporário do bucket
export async function photoUrl(client: SupabaseClient, logId: string, path: string | null): Promise<string | null> {
  const local = await db.photos.get(logId)
  if (local) return URL.createObjectURL(local.blob)
  if (!path) return null
  const { data } = await client.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60)
  return data?.signedUrl ?? null
}
