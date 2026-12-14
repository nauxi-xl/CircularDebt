import { createClient } from '@supabase/supabase-js'
import type { GroupData, Tx } from './types'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.code === '23505' ? 'Tên này đã tồn tại.' : error.message)
  return data as T
}

export const createGroup = (name: string) => rpc<string>('create_group', { p_name: name })
export const fetchGroup = (secret: string) => rpc<GroupData | null>('get_group', { p_secret: secret })
export const addMember = (secret: string, name: string) => rpc<void>('add_member', { p_secret: secret, p_name: name })
export const deleteMember = (secret: string, id: string) => rpc<void>('delete_member', { p_secret: secret, p_id: id })
export const addCategory = (secret: string, name: string, parentId: string | null) =>
  rpc<string>('add_category', { p_secret: secret, p_name: name, p_parent: parentId })
export const renameCategory = (secret: string, id: string, name: string, parentId: string | null) =>
  rpc<void>('rename_category', { p_secret: secret, p_id: id, p_name: name, p_parent: parentId })
export const deleteCategory = (secret: string, id: string) => rpc<void>('delete_category', { p_secret: secret, p_id: id })
export const saveTx = (secret: string, tx: Omit<Tx, 'id' | 'createdAt'> & { id?: string }) => rpc<void>('save_transaction', { p_secret: secret, p_tx: tx })
export const deleteTx = (secret: string, id: string) => rpc<void>('delete_transaction', { p_secret: secret, p_id: id })
