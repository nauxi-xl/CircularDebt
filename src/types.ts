export type TxKind = 'expense' | 'loan' | 'repayment'
export interface Member {
  id: string
  name: string
  bankBin?: string | null
  bankAccount?: string | null
  bankAccountName?: string | null
}
export interface Category { id: string; name: string; parentId: string | null }
export interface Share { memberId: string; amount: number }
export interface Tx {
  id: string; kind: TxKind; payerId: string; amount: number
  categoryId: string | null; note: string
  date: string // 'YYYY-MM-DD'
  createdAt: string // ISO, dùng để xếp thứ tự "cũ nhất"
  deletedAt?: string | null
  shares: Share[]
}
export interface GroupData { name: string; members: Member[]; categories: Category[]; transactions: Tx[]; deletedTransactions?: Tx[] }
export interface DebtEntry { txId: string; from: string; to: string; amount: number; original: number; date: string; createdAt: string }
// from nợ to. entries là các khoản tạo nên mũi tên (cho bảng chi tiết).
export interface Arrow { from: string; to: string; amount: number; entries: DebtEntry[] }
