import type { Category, Member, Tx } from '../types'

export interface ImportPreview {
  groupName: string
  members: Member[]
  categories: Category[]
  transactions: Tx[]
  payload: Record<string, unknown>
}

export function parseImportJson(rawText: string): ImportPreview {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('Tệp không phải định dạng JSON hợp lệ.')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Cấu trúc JSON không hợp lệ.')
  }

  const root = parsed as Record<string, unknown>
  const grp = (root.group && typeof root.group === 'object' ? root.group : root) as Record<string, unknown>

  if (!Array.isArray(grp.members) || !Array.isArray(grp.categories) || !Array.isArray(grp.transactions)) {
    throw new Error('JSON thiếu trường members, categories hoặc transactions.')
  }

  const members = grp.members as Member[]
  const categories = grp.categories as Category[]
  const transactions = grp.transactions as Tx[]

  if (members.length > 60) throw new Error('Tệp JSON vượt quá giới hạn 60 thành viên.')
  if (categories.length > 150) throw new Error('Tệp JSON vượt quá giới hạn 150 loại chi.')
  if (transactions.length > 5000) throw new Error('Tệp JSON vượt quá giới hạn 5.000 giao dịch.')

  const memberIds = new Set(members.map((m) => m.id))
  for (const m of members) {
    if (!m || typeof m.name !== 'string' || !m.name.trim()) {
      throw new Error('Có thành viên thiếu tên hợp lệ trong tệp JSON.')
    }
  }
  for (const t of transactions) {
    if (!t || !['expense', 'loan', 'repayment'].includes(t.kind)) {
      throw new Error('Có giao dịch có loại không hợp lệ trong tệp JSON.')
    }
    if (!Number.isSafeInteger(t.amount) || t.amount <= 0) {
      throw new Error('Có giao dịch có số tiền không hợp lệ trong tệp JSON.')
    }
    if (!memberIds.has(t.payerId)) {
      throw new Error('Có giao dịch tham chiếu người trả không tồn tại trong danh sách thành viên.')
    }
    if (!Array.isArray(t.shares) || t.shares.length === 0) {
      throw new Error('Có giao dịch thiếu phần chia trong tệp JSON.')
    }
    const shareSum = t.shares.reduce((s, sh) => s + (Number.isSafeInteger(sh.amount) ? sh.amount : 0), 0)
    if (shareSum !== t.amount) {
      throw new Error('Có giao dịch có tổng phần chia không khớp số tiền.')
    }
  }

  return {
    groupName: typeof grp.name === 'string' && grp.name.trim() ? grp.name.trim() : 'Nhóm nhập từ JSON',
    members,
    categories,
    transactions,
    payload: root,
  }
}
