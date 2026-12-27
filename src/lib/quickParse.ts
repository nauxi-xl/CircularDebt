import { parseVnd } from './money'
import { stripVietnamese } from './vietqr'
import type { Category, Member, TxKind } from '../types'

export interface QuickTxDraft {
  kind: TxKind
  payerId: string
  otherId: string
  participantIds: string[]
  amount: number | null
  categoryId: string
  note: string
  ready: boolean
  reason?: string
}

function norm(s: string): string {
  return stripVietnamese(s).toLowerCase()
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

interface MemberAlias {
  member: Member
  aliasNorm: string
  aliasOrig: string
}

function buildMemberAliases(members: Member[]): MemberAlias[] {
  const fullList: MemberAlias[] = []
  const twoWordCounts = new Map<string, number>()
  const oneWordCounts = new Map<string, number>()

  for (const m of members) {
    const wordsOrig = m.name.trim().split(/\s+/).filter(Boolean)
    const wordsNorm = wordsOrig.map(norm).filter(Boolean)
    if (wordsNorm.length === 0) continue

    fullList.push({
      member: m,
      aliasNorm: wordsNorm.join(' '),
      aliasOrig: wordsOrig.join(' '),
    })

    if (wordsNorm.length >= 3) {
      const two = wordsNorm.slice(-2).join(' ')
      twoWordCounts.set(two, (twoWordCounts.get(two) ?? 0) + 1)
    }
    if (wordsNorm.length >= 2) {
      const one = wordsNorm[wordsNorm.length - 1]
      oneWordCounts.set(one, (oneWordCounts.get(one) ?? 0) + 1)
    }
  }

  const aliases: MemberAlias[] = [...fullList]
  for (const m of members) {
    const wordsOrig = m.name.trim().split(/\s+/).filter(Boolean)
    const wordsNorm = wordsOrig.map(norm).filter(Boolean)
    if (wordsNorm.length >= 3) {
      const two = wordsNorm.slice(-2).join(' ')
      if (twoWordCounts.get(two) === 1) {
        aliases.push({ member: m, aliasNorm: two, aliasOrig: wordsOrig.slice(-2).join(' ') })
      }
    }
    if (wordsNorm.length >= 2) {
      const one = wordsNorm[wordsNorm.length - 1]
      if (oneWordCounts.get(one) === 1) {
        aliases.push({ member: m, aliasNorm: one, aliasOrig: wordsOrig[wordsOrig.length - 1] })
      }
    }
  }

  // Sort longest alias first so full names / 2-word aliases take priority over 1-word aliases
  return aliases.sort((a, b) => b.aliasNorm.length - a.aliasNorm.length)
}

interface MemberHit {
  member: Member
  index: number
  len: number
  matchedText: string
}

function findMembersInText(textOrig: string, textNorm: string, members: Member[]): MemberHit[] {
  const aliases = buildMemberAliases(members)
  const hits: MemberHit[] = []
  const used = new Array<boolean>(textNorm.length).fill(false)

  for (const al of aliases) {
    if (!al.aliasNorm) continue
    const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(al.aliasNorm)}(?=$|[^a-z0-9])`, 'g')
    let match: RegExpExecArray | null
    while ((match = re.exec(textNorm)) !== null) {
      const start = match.index + match[1].length
      const end = start + al.aliasNorm.length
      // Guard against false positive like "Ăn" matching "An" when original token has different Vietnamese vowel
      const origSlice = textOrig.slice(start, end)
      if (origSlice.length === al.aliasOrig.length && origSlice.toLowerCase() !== al.aliasOrig.toLowerCase()) {
        const hasAccentMismatch =
          /[ăâđêôơư]/i.test(origSlice) && !/[ăâđêôơư]/i.test(al.aliasOrig)
        if (hasAccentMismatch) continue
      }
      let overlap = false
      for (let i = start; i < end; i++) {
        if (used[i]) { overlap = true; break }
      }
      if (!overlap) {
        for (let i = start; i < end; i++) used[i] = true
        hits.push({
          member: al.member,
          index: start,
          len: al.aliasNorm.length,
          matchedText: origSlice || al.aliasOrig,
        })
      }
    }
  }
  return hits.sort((a, b) => a.index - b.index)
}

export function parseQuickTx(
  input: string,
  members: Member[],
  categories: Category[],
  myMemberId: string | null
): QuickTxDraft {
  const defaultPayer = (myMemberId && members.some((m) => m.id === myMemberId) ? myMemberId : members[0]?.id) ?? ''
  const allIds = members.map((m) => m.id)

  const trimmed = input.trim()
  if (!trimmed) {
    return {
      kind: 'expense',
      payerId: defaultPayer,
      otherId: '',
      participantIds: allIds,
      amount: null,
      categoryId: '',
      note: '',
      ready: false,
      reason: 'Nhập câu mô tả giao dịch.',
    }
  }

  const textNorm = norm(trimmed)

  // 1. Extract amount expression (e.g. 450k, 1.5tr, 45k + 30k, 150.000)
  const amtRe = /(\d+(?:[.,]\d+)?\s*(?:tr|trieu|m|k|nghin|ngan|d|vnd)?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*(?:tr|trieu|m|k|nghin|ngan|d|vnd)?)*)/gi
  let amount: number | null = null
  let amtMatchStr = ''
  let amtMatch: RegExpExecArray | null
  while ((amtMatch = amtRe.exec(textNorm)) !== null) {
    const cand = amtMatch[1].trim()
    const parsed = parseVnd(cand)
    if (parsed !== null && (parsed >= 1000 || /[a-z]/i.test(cand))) {
      amount = parsed
      amtMatchStr = cand
      break
    }
  }

  // 2. Detect kind
  let kind: TxKind = 'expense'
  if (/\b(tra no|ck tra|tra lai|chuyen tra)\b/.test(textNorm)) {
    kind = 'repayment'
  } else if (/\b(cho\s+.+\s+(?:muon|vay)|muon|vay)\b/.test(textNorm)) {
    kind = 'loan'
  }

  // 3. Detect member mentions (full name, unique 2-word suffix, or unique given name)
  const hits = findMembersInText(trimmed, textNorm, members)
  let payerId = defaultPayer
  let otherId = ''
  let participantIds = allIds

  if (kind === 'repayment') {
    const kwMatch = /\b(tra no|ck tra|tra lai|chuyen tra)\b/.exec(textNorm)
    const kwIdx = kwMatch ? kwMatch.index : -1
    const before = hits.filter((h) => kwIdx >= 0 && h.index < kwIdx)
    const after = hits.filter((h) => kwIdx >= 0 && h.index > kwIdx)
    if (before.length > 0 && after.length > 0) {
      payerId = before[0].member.id
      otherId = after[0].member.id
    } else if (hits.length >= 2) {
      payerId = hits[0].member.id
      otherId = hits[1].member.id
    } else if (hits.length === 1) {
      payerId = defaultPayer
      otherId = hits[0].member.id
    }
  } else if (kind === 'loan') {
    const muonMatch = /\b(muon|vay)\b/.exec(textNorm)
    const choMatch = /\bcho\b/.exec(textNorm)
    const muonIdx = muonMatch ? muonMatch.index : -1
    if (choMatch && muonIdx > choMatch.index) {
      const beforeCho = hits.filter((h) => h.index < choMatch.index)
      const between = hits.filter((h) => h.index > choMatch.index && h.index < muonIdx)
      if (beforeCho.length > 0) payerId = beforeCho[0].member.id
      if (between.length > 0) otherId = between[0].member.id
      else if (hits.length > 0 && hits[0].member.id !== payerId) otherId = hits[0].member.id
    } else if (muonIdx >= 0) {
      const before = hits.filter((h) => h.index < muonIdx)
      const after = hits.filter((h) => h.index > muonIdx)
      if (before.length > 0 && after.length > 0) {
        otherId = before[0].member.id
        payerId = after[0].member.id
      } else if (before.length > 0) {
        otherId = before[0].member.id
        payerId = defaultPayer
      } else if (after.length > 0) {
        otherId = after[0].member.id
        payerId = defaultPayer
      }
    }
  } else {
    const payVerb = /\b(tra|chi|mua|thanh toan|ung)\b/.exec(textNorm)
    const exclKw = /\b(tru|khong tinh|ko tinh|bo)\b/.exec(textNorm)
    const inclKw = /\b(cho|cung|gom|chia)\b/.exec(textNorm)

    const payerHit = payVerb ? hits.find((h) => h.index < payVerb.index) : undefined
    if (payerHit) payerId = payerHit.member.id

    if (exclKw) {
      const excluded = hits.filter((h) => h.index > exclKw.index).map((h) => h.member.id)
      if (excluded.length > 0) {
        participantIds = allIds.filter((id) => !excluded.includes(id))
      }
    } else if (inclKw) {
      const included = hits.filter((h) => h.index > inclKw.index).map((h) => h.member.id)
      if (included.length > 0) {
        participantIds = [...new Set(included)]
      }
    } else {
      const others = hits.filter((h) => h.member.id !== payerId || (payVerb && h.index > payVerb.index))
      if (others.length >= 2) {
        participantIds = [...new Set(others.map((h) => h.member.id))]
      }
    }
  }

  // 4. Match category
  let categoryId = ''
  if (kind === 'expense') {
    const sortedCats = [...categories].sort((a, b) => norm(b.name).length - norm(a.name).length)
    for (const c of sortedCats) {
      const cn = norm(c.name)
      if (cn && textNorm.includes(cn)) {
        categoryId = c.id
        break
      }
    }
  }

  // 5. Build clean note
  let note = trimmed
  if (amtMatchStr) {
    const idx = norm(note).indexOf(amtMatchStr)
    if (idx >= 0) {
      note = (note.slice(0, idx) + ' ' + note.slice(idx + amtMatchStr.length)).trim()
    }
  }
  for (const h of hits) {
    const re = new RegExp(`(^|\\s)${escapeRegExp(h.matchedText)}(?=$|\\s)`, 'gi')
    note = note.replace(re, ' ')
  }
  note = note
    .replace(/(^|\s)(trả nợ|ck trả|cho|mượn|vay|trả|chi|mua|thanh toán|ứng|trừ|không tính|ko tính|cùng|gồm|chia)(?=$|\s)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // 6. Readiness check
  let ready = true
  let reason: string | undefined
  if (amount === null) {
    ready = false
    reason = 'Chưa nhận diện được số tiền (VD: 150k, 1.5tr).'
  } else if (!payerId) {
    ready = false
    reason = 'Chưa xác định được người trả.'
  } else if (kind !== 'expense' && (!otherId || otherId === payerId)) {
    ready = false
    reason = kind === 'loan' ? 'Chưa xác định được người mượn khác người cho mượn.' : 'Chưa xác định được người nhận tiền trả.'
  } else if (kind === 'expense' && participantIds.length === 0) {
    ready = false
    reason = 'Chưa có người tham gia chia tiền.'
  }

  return {
    kind,
    payerId,
    otherId,
    participantIds,
    amount,
    categoryId,
    note,
    ready,
    reason,
  }
}
