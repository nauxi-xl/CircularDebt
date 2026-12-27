import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import { hashSecret } from './lib/storage'
import type { GroupData, Tx } from './types'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.code === '23505' ? 'Tên này đã tồn tại.' : error.message)
  return data as T
}

function topicOf(key: string): string {
  return `cd-group-${hashSecret(key)}`
}

const channels = new Map<string, RealtimeChannel>()

function notifyGroup(key: string): void {
  const ch = channels.get(topicOf(key))
  if (!ch) return
  void ch.send({ type: 'broadcast', event: 'changed', payload: { ts: Date.now() } }).catch(() => {})
}

export function subscribeGroupChanges(viewOrEditKey: string, onChange: () => void): () => void {
  const topic = topicOf(viewOrEditKey)
  const ch = supabase.channel(topic)
  channels.set(topic, ch)
  ch.on('broadcast', { event: 'changed' }, () => onChange()).subscribe()
  return () => {
    if (channels.get(topic) === ch) channels.delete(topic)
    void supabase.removeChannel(ch)
  }
}

async function mutate<T>(secret: string, fn: string, args: Record<string, unknown>, viewSecret?: string): Promise<T> {
  const res = await rpc<T>(fn, args)
  notifyGroup(secret)
  if (viewSecret) notifyGroup(viewSecret)
  return res
}

export const createGroup = (name: string) => rpc<string>('create_group', { p_name: name })
export const fetchGroup = (secret: string) => rpc<GroupData | null>('get_group', { p_secret: secret })
export const fetchGroupReadonly = (viewSecret: string) =>
  rpc<GroupData | null>('get_group_readonly', { p_view_secret: viewSecret })

export const renameGroup = (secret: string, name: string, viewSecret?: string) =>
  mutate<void>(secret, 'rename_group', { p_secret: secret, p_name: name }, viewSecret)

export const addMember = (secret: string, name: string, viewSecret?: string) =>
  mutate<void>(secret, 'add_member', { p_secret: secret, p_name: name }, viewSecret)

export const renameMember = (secret: string, id: string, name: string, viewSecret?: string) =>
  mutate<void>(secret, 'rename_member', { p_secret: secret, p_id: id, p_name: name }, viewSecret)

export const updateMemberQr = (
  secret: string,
  id: string,
  qrImage: string | null,
  qrPayload?: string | null,
  viewSecret?: string
) =>
  mutate<void>(
    secret,
    'update_member_qr',
    { p_secret: secret, p_id: id, p_qr_image: qrImage, p_qr_payload: qrPayload ?? null },
    viewSecret
  )

export const deleteMember = (secret: string, id: string, viewSecret?: string) =>
  mutate<void>(secret, 'delete_member', { p_secret: secret, p_id: id }, viewSecret)

export const addCategory = (secret: string, name: string, parentId: string | null, viewSecret?: string) =>
  mutate<string>(secret, 'add_category', { p_secret: secret, p_name: name, p_parent: parentId }, viewSecret)

export const renameCategory = (secret: string, id: string, name: string, parentId: string | null, viewSecret?: string) =>
  mutate<void>(secret, 'rename_category', { p_secret: secret, p_id: id, p_name: name, p_parent: parentId }, viewSecret)

export const deleteCategory = (secret: string, id: string, viewSecret?: string) =>
  mutate<void>(secret, 'delete_category', { p_secret: secret, p_id: id }, viewSecret)

export const saveTx = (
  secret: string,
  tx: Omit<Tx, 'id' | 'createdAt'> & { id?: string },
  viewSecret?: string
) => mutate<void>(secret, 'save_transaction', { p_secret: secret, p_tx: tx }, viewSecret)

export const deleteTx = (secret: string, id: string, viewSecret?: string) =>
  mutate<void>(secret, 'delete_transaction', { p_secret: secret, p_id: id }, viewSecret)

export const restoreTx = (secret: string, id: string, viewSecret?: string) =>
  mutate<void>(secret, 'restore_transaction', { p_secret: secret, p_id: id }, viewSecret)

export const purgeTx = (secret: string, id: string, viewSecret?: string) =>
  mutate<void>(secret, 'purge_transaction', { p_secret: secret, p_id: id }, viewSecret)

export const importGroupJson = (
  secret: string,
  payload: Record<string, unknown>,
  mode: 'merge' | 'replace',
  viewSecret?: string
) =>
  mutate<{ membersAdded: number; categoriesAdded: number; transactionsAdded: number }>(
    secret,
    'import_group_json',
    { p_secret: secret, p_payload: payload, p_mode: mode },
    viewSecret
  )
