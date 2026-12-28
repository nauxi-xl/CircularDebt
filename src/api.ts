import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import { clearSessionPin, hashSecret, loadSessionPin } from './lib/storage'
import type { GroupData, Tx } from './types'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

let pinRequiredHandler: ((secret: string, message: string) => void) | null = null

export function setPinRequiredHandler(fn: ((secret: string, message: string) => void) | null): void {
  pinRequiredHandler = fn
}

async function rpc<T>(fn: string, args: Record<string, unknown>, secretForPin?: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) {
    if (error.code === '23505') {
      const msg = error.message.includes('secret')
        ? 'Mã nhóm này đã được sử dụng, hãy chọn mã khác.'
        : 'Tên này đã tồn tại.'
      throw new Error(msg)
    }
    const pinPrefix = /^(PIN_REQUIRED|PIN_INVALID):\s*/.exec(error.message)
    if (pinPrefix) {
      const clean = error.message.slice(pinPrefix[0].length)
      if (secretForPin) {
        clearSessionPin(secretForPin)
        pinRequiredHandler?.(secretForPin, clean)
      }
      throw new Error(clean)
    }
    throw new Error(error.message)
  }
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
  const finalArgs = 'p_pin' in args ? args : { ...args, p_pin: loadSessionPin(secret) }
  const res = await rpc<T>(fn, finalArgs, secret)
  notifyGroup(secret)
  if (viewSecret) notifyGroup(viewSecret)
  return res
}

export interface ResolveGroupResult {
  found: boolean
  readOnly?: boolean
  secret?: string
  name?: string
}

export const createGroup = (name: string, customCode?: string) =>
  rpc<string>('create_group', { p_name: name, p_custom_code: customCode?.trim() || null })

export const resolveGroupCode = (code: string) =>
  rpc<ResolveGroupResult>('resolve_group_code', { p_code: code })

export const fetchGroup = (secret: string) => rpc<GroupData | null>('get_group', { p_secret: secret })
export const fetchGroupReadonly = (viewSecret: string) =>
  rpc<GroupData | null>('get_group_readonly', { p_view_secret: viewSecret })

export const verifyGroupPin = (secret: string, pin: string) =>
  rpc<boolean>('verify_group_pin', { p_secret: secret, p_pin: pin })

export const setGroupPin = (
  secret: string,
  newPin: string | null,
  currentPin?: string | null,
  viewSecret?: string
) =>
  mutate<void>(
    secret,
    'set_group_pin',
    {
      p_secret: secret,
      p_new_pin: newPin,
      p_current_pin: currentPin ?? loadSessionPin(secret),
    },
    viewSecret
  )

export const rotateGroupSecret = (
  secret: string,
  target: 'edit' | 'view',
  customCode?: string | null,
  viewSecret?: string
) =>
  mutate<string>(
    secret,
    'rotate_group_secret',
    { p_secret: secret, p_target: target, p_custom_code: customCode?.trim() || null },
    viewSecret
  )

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
