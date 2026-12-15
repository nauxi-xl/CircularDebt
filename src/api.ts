import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { GroupData, Tx } from './types'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.code === '23505' ? 'Tên này đã tồn tại.' : error.message)
  return data as T
}

function topicOf(secret: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < secret.length; i++) {
    const c = secret.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0
  }
  return `cd-group-${h1.toString(16)}-${h2.toString(16)}`
}

const channels = new Map<string, RealtimeChannel>()

function notifyGroup(secret: string): void {
  const ch = channels.get(topicOf(secret))
  if (!ch) return
  void ch.send({ type: 'broadcast', event: 'changed', payload: { ts: Date.now() } }).catch(() => {})
}

export function subscribeGroupChanges(secret: string, onChange: () => void): () => void {
  const topic = topicOf(secret)
  const ch = supabase.channel(topic)
  channels.set(topic, ch)
  ch.on('broadcast', { event: 'changed' }, () => onChange()).subscribe()
  return () => {
    if (channels.get(topic) === ch) channels.delete(topic)
    void supabase.removeChannel(ch)
  }
}

async function mutate<T>(secret: string, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await rpc<T>(fn, args)
  notifyGroup(secret)
  return res
}

export const createGroup = (name: string) => rpc<string>('create_group', { p_name: name })
export const fetchGroup = (secret: string) => rpc<GroupData | null>('get_group', { p_secret: secret })
export const addMember = (secret: string, name: string) => mutate<void>(secret, 'add_member', { p_secret: secret, p_name: name })
export const updateMemberBank = (secret: string, id: string, bankBin: string, bankAccount: string, bankAccountName: string) =>
  mutate<void>(secret, 'update_member_bank', { p_secret: secret, p_id: id, p_bank_bin: bankBin, p_bank_account: bankAccount, p_bank_account_name: bankAccountName })
export const deleteMember = (secret: string, id: string) => mutate<void>(secret, 'delete_member', { p_secret: secret, p_id: id })
export const addCategory = (secret: string, name: string, parentId: string | null) =>
  mutate<string>(secret, 'add_category', { p_secret: secret, p_name: name, p_parent: parentId })
export const renameCategory = (secret: string, id: string, name: string, parentId: string | null) =>
  mutate<void>(secret, 'rename_category', { p_secret: secret, p_id: id, p_name: name, p_parent: parentId })
export const deleteCategory = (secret: string, id: string) => mutate<void>(secret, 'delete_category', { p_secret: secret, p_id: id })
export const saveTx = (secret: string, tx: Omit<Tx, 'id' | 'createdAt'> & { id?: string }) => mutate<void>(secret, 'save_transaction', { p_secret: secret, p_tx: tx })
export const deleteTx = (secret: string, id: string) => mutate<void>(secret, 'delete_transaction', { p_secret: secret, p_id: id })
export const restoreTx = (secret: string, id: string) => mutate<void>(secret, 'restore_transaction', { p_secret: secret, p_id: id })
export const purgeTx = (secret: string, id: string) => mutate<void>(secret, 'purge_transaction', { p_secret: secret, p_id: id })
