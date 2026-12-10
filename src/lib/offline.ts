// Offline support: read-through cache for lists, and an outbox that holds
// writes made without signal until the connection comes back.
import { get, set, del, keys } from 'idb-keyval'
import { supabase } from './supabase'

const CACHE_PREFIX = 'cache:'
const LEGACY_OUTBOX_KEY = 'outbox'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:/

// Everything is stored per signed-in user, so on a shared phone one person's
// cached patients never show for another. No user = nothing is read or written.
let userId: string | null = null
const outboxKey = () => (userId ? `outbox:${userId}` : null)
const cacheKey = (key: string) => (userId ? `${CACHE_PREFIX}${userId}:${key}` : null)

/** Call when the signed-in user changes (null on sign-out). */
export async function setOfflineUser(id: string | null) {
  userId = id
  if (id) {
    try {
      // one-time move from the old shared keys: the old outbox can only be this
      // device's last user's unsent work; old shared cache is dropped
      const legacy = (await get(LEGACY_OUTBOX_KEY)) as OutboxOp[] | undefined
      if (legacy?.length) {
        const mine = ((await get(`outbox:${id}`)) as OutboxOp[] | undefined) ?? []
        await set(`outbox:${id}`, [...mine, ...legacy])
      }
      if (legacy) await del(LEGACY_OUTBOX_KEY)
      const all = await keys()
      await Promise.all(
        all
          .filter((k) => typeof k === 'string' && k.startsWith(CACHE_PREFIX) && !UUID.test(k.slice(CACHE_PREFIX.length)))
          .map((k) => del(k)),
      )
    } catch {
      // storage blocked; nothing to migrate
    }
  }
  notify()
}

// ---------- read cache ----------

export async function cachePut(key: string, value: unknown) {
  const k = cacheKey(key)
  if (!k) return
  try {
    await set(k, value)
  } catch {
    // storage full or blocked; the app still works online
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const k = cacheKey(key)
  if (!k) return null
  try {
    return ((await get(k)) as T) ?? null
  } catch {
    return null
  }
}

/** Remove one user's cached copies (not their unsent outbox). */
export async function clearCache(id: string) {
  try {
    const all = await keys()
    await Promise.all(
      all.filter((k) => typeof k === 'string' && k.startsWith(`${CACHE_PREFIX}${id}:`)).map((k) => del(k)),
    )
  } catch {
    // storage blocked
  }
}

// ---------- outbox ----------

export interface OutboxOp {
  id: string
  table: 'tube_changes' | 'patient_notes' | 'visits' | 'tto_items' | 'tasks' | 'documents' | 'patients_update'
  payload: Record<string, unknown>
  /** photo captured in the field, uploaded on sync */
  file?: { name: string; blob: Blob; patientId: string; docType: string }
  queuedAt: string
}

async function readOutbox(): Promise<OutboxOp[]> {
  const k = outboxKey()
  if (!k) return []
  try {
    return ((await get(k)) as OutboxOp[]) ?? []
  } catch {
    return []
  }
}

async function writeOutbox(ops: OutboxOp[]) {
  const k = outboxKey()
  if (!k) throw new Error('Not signed in')
  await set(k, ops)
  notify()
}

export async function enqueue(op: Omit<OutboxOp, 'id' | 'queuedAt'>) {
  const ops = await readOutbox()
  ops.push({ ...op, id: crypto.randomUUID(), queuedAt: new Date().toISOString() })
  await writeOutbox(ops)
}

export async function pendingCount(): Promise<number> {
  return (await readOutbox()).length
}

let flushing = false

/** Push everything queued while offline. Ops that fail stay queued for the next attempt. */
export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  if (flushing || !navigator.onLine) return { sent: 0, failed: 0 }
  const key = outboxKey()
  if (!key) return { sent: 0, failed: 0 }
  flushing = true
  try {
    const ops = await readOutbox()
    if (!ops.length) return { sent: 0, failed: 0 }

    const remaining: OutboxOp[] = []
    let sent = 0

    for (const op of ops) {
      try {
        if (op.table === 'patients_update') {
          const { id, ...patch } = op.payload as { id: string }
          const { error } = await supabase.from('patients').update(patch).eq('id', id)
          if (error) throw error
        } else if (op.file) {
          const path = `${op.file.patientId}/${Date.now()}_${op.file.name}`
          const { error: upErr } = await supabase.storage
            .from('patient-docs')
            .upload(path, op.file.blob)
          if (upErr) throw upErr
          const { error } = await supabase.from('documents').insert({
            ...op.payload,
            storage_path: path,
          })
          if (error) throw error
        } else {
          const { error } = await supabase.from(op.table).insert(op.payload)
          if (error) throw error
        }
        sent++
      } catch {
        remaining.push(op)
      }
    }

    // write back to the same user's outbox even if someone signed out meanwhile
    await set(key, remaining)
    notify()
    return { sent, failed: remaining.length }
  } finally {
    flushing = false
  }
}

// ---------- change notification ----------

type Listener = () => void
const listeners = new Set<Listener>()

function notify() {
  listeners.forEach((l) => l())
}

export function onOutboxChange(cb: Listener) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

// flush automatically whenever the connection returns
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushOutbox().then(notify)
  })
}

// ---------- helper used by pages ----------

/**
 * Insert a row, or queue it when offline. Returns true when it reached the server.
 */
export async function saveRow(
  table: OutboxOp['table'],
  payload: Record<string, unknown>,
): Promise<{ online: boolean; error?: string }> {
  if (!navigator.onLine) {
    await enqueue({ table, payload })
    return { online: false }
  }
  try {
    if (table === 'patients_update') {
      const { id, ...patch } = payload as { id: string }
      const { error } = await supabase.from('patients').update(patch).eq('id', id)
      if (error) throw error
    } else {
      const { error } = await supabase.from(table).insert(payload)
      if (error) throw error
    }
    return { online: true }
  } catch (err) {
    // network died mid-request: keep the work rather than losing it
    if (!navigator.onLine) {
      await enqueue({ table, payload })
      return { online: false }
    }
    return { online: true, error: err instanceof Error ? err.message : String(err) }
  }
}
