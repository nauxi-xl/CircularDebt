export type TxKind = 'expense' | 'loan' | 'repayment'
export type DebtMode = 'raw' | 'pairwise' | 'minimal'

export type ExtraSplitMode = 'proportional' | 'equal'

export interface Member {
  id: string
  name: string
  qrImage?: string | null
  qrPayload?: string | null
}

export interface BillItem {
  id: string
  name: string
  amount: number
  memberIds: string[]
}

export interface TxItemized {
  items: BillItem[]
  extraFee: number
  discount: number
  extraMode: ExtraSplitMode
  extraFeeInput?: string
  discountInput?: string
}

export interface Category {
  id: string
  name: string
  parentId: string | null
}

export interface Share {
  memberId: string
  amount: number
}

export interface Tx {
  id: string
  kind: TxKind
  payerId: string
  amount: number
  categoryId: string | null
  note: string
  date: string // 'YYYY-MM-DD'
  createdAt: string // ISO
  deletedAt?: string | null
  isNettingSettlement?: boolean
  updatedAt?: string
  updatedByName?: string | null
  itemized?: TxItemized | null
  shares: Share[]
}

export interface GroupData {
  name: string
  code?: string
  viewSecret?: string
  readOnly?: boolean
  hasPin?: boolean
  pinVersion?: number
  members: Member[]
  categories: Category[]
  transactions: Tx[]
  deletedTransactions?: Tx[]
}

export interface DebtEntry {
  txId: string
  kind: TxKind
  categoryId: string | null
  note: string
  from: string
  to: string
  amount: number
  original: number
  date: string
  createdAt: string
  isNettingSettlement?: boolean
}

export type ArrowAdjustment =
  | { kind: 'cycle'; amount: number; path: string[]; stepIndex: number }
  | { kind: 'bridge_in'; amount: number; via: string; stepIndex: number }
  | { kind: 'bridge_out'; amount: number; via: string; to: string; stepIndex: number }

// from nợ to.
export interface Arrow {
  from: string
  to: string
  amount: number
  entries: DebtEntry[]
  directEntries: DebtEntry[]
  counterEntries: DebtEntry[]
  adjustments: ArrowAdjustment[]
  isIndirect?: boolean
  overpaymentAmount?: number
}
