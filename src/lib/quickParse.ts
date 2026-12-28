import { formatVnd, parseVnd } from './money'
import { splitWeighted } from './split'
import type { Category, Member, Share, TxKind } from '../types'

export interface QuickTxDraft {
  kind: TxKind
  payerId: string
  otherId: string
  participantIds: string[]
  amount: number | null
  categoryId: string
  note: string
  date: string
  dateExplicit: boolean
  splitMode: 'equal' | 'custom' | 'ratio'
  shares?: Share[]
  customAmounts?: Record<string, number>
  ratios?: Record<string, number>
  ready: boolean
  reason?: string
}

export interface QuickBatchTxLine {
  lineIndex: number
  raw: string
  draft: QuickTxDraft
}

export interface QuickBatchItemLine {
  lineIndex: number
  raw: string
  name: string
  amount: number | null
  memberIds: string[]
  ready: boolean
  reason?: string
}

function norm(s: string): string {
  return s
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function formatDateLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function shiftDays(base: Date, delta: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta)
  return formatDateLocal(d)
}

function extractNaturalDate(text: string, refDate: Date): { date: string; explicit: boolean; cleaned: string } {
  const defaultDate = formatDateLocal(refDate)
  const textNorm = norm(text)

  const relKeywords: [RegExp, number][] = [
    [/(^|\s)(hom nay)(?=$|[\s,.;])/i, 0],
    [/(^|\s)(hom qua)(?=$|[\s,.;])/i, -1],
    [/(^|\s)(hom kia)(?=$|[\s,.;])/i, -2],
  ]
  for (const [re, delta] of relKeywords) {
    const m = re.exec(textNorm)
    if (m) {
      const start = m.index + m[1].length
      const end = start + m[2].length
      const cleaned = (text.slice(0, start) + ' ' + text.slice(end)).replace(/\s+/g, ' ').trim()
      return { date: shiftDays(refDate, delta), explicit: true, cleaned }
    }
  }

  // Match dd/mm or dd/mm/yyyy (or dd-mm), avoiding currency division like 300k/2
  const dmRe = /(^|\s)(?:ngay\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?(?=$|[\s,.;])/gi
  let dmMatch: RegExpExecArray | null
  while ((dmMatch = dmRe.exec(textNorm)) !== null) {
    const dd = Number(dmMatch[2])
    const mm = Number(dmMatch[3])
    const yyyy = dmMatch[4] ? Number(dmMatch[4]) : refDate.getFullYear()
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 2000 && yyyy <= 2100) {
      const check = new Date(yyyy, mm - 1, dd)
      if (check.getFullYear() === yyyy && check.getMonth() === mm - 1 && check.getDate() === dd) {
        const start = dmMatch.index + dmMatch[1].length
        const end = dmMatch.index + dmMatch[0].length
        const cleaned = (text.slice(0, start) + ' ' + text.slice(end)).replace(/\s+/g, ' ').trim()
        return { date: formatDateLocal(check), explicit: true, cleaned }
      }
    }
  }

  return { date: defaultDate, explicit: false, cleaned: text }
}

interface MemberAlias {
  member: Member
  aliasNorm: string
  aliasOrig: string
  wordCount: number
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
      wordCount: wordsNorm.length,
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
        aliases.push({ member: m, aliasNorm: two, aliasOrig: wordsOrig.slice(-2).join(' '), wordCount: 2 })
      }
    }
    if (wordsNorm.length >= 2) {
      const one = wordsNorm[wordsNorm.length - 1]
      if (oneWordCounts.get(one) === 1) {
        aliases.push({ member: m, aliasNorm: one, aliasOrig: wordsOrig[wordsOrig.length - 1], wordCount: 1 })
      }
    }
  }

  return aliases.sort((a, b) => b.aliasNorm.length - a.aliasNorm.length)
}

interface MemberHit {
  member: Member
  index: number
  end: number
  len: number
  matchedText: string
  hasAt: boolean
}

const NON_ASCII_VI = /[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i

function findMembersInText(textOrig: string, textNorm: string, members: Member[]): MemberHit[] {
  const aliases = buildMemberAliases(members)
  const hits: MemberHit[] = []
  const used = new Array<boolean>(textNorm.length).fill(false)

  for (const al of aliases) {
    if (!al.aliasNorm) continue
    const re = new RegExp(`(^|[^a-z0-9@])(@?)(${escapeRegExp(al.aliasNorm)})(?=$|[^a-z0-9])`, 'g')
    let match: RegExpExecArray | null
    while ((match = re.exec(textNorm)) !== null) {
      const atLen = match[2].length
      const hasAt = atLen > 0
      const start = match.index + match[1].length
      const aliasStart = start + atLen
      const end = aliasStart + al.aliasNorm.length
      const origSlice = textOrig.slice(aliasStart, end)

      if (!hasAt) {
        // Guard: "Ăn" must not match "An", and accented Vietnamese words should not falsely match plain ASCII names
        if (origSlice.length === al.aliasOrig.length && origSlice.toLowerCase() !== al.aliasOrig.toLowerCase()) {
          const origHasSpecial = /[ăâđêôơư]/i.test(origSlice) && !/[ăâđêôơư]/i.test(al.aliasOrig)
          const origAccentedWhileAliasAscii = NON_ASCII_VI.test(origSlice) && !NON_ASCII_VI.test(al.aliasOrig)
          if (origHasSpecial || origAccentedWhileAliasAscii) continue
        }
        // Guard common Vietnamese compound words for 1-word aliases (e.g. "chi tiêu", "chi phí")
        if (al.wordCount === 1 && al.aliasNorm === 'chi') {
          const after = textNorm.slice(end)
          if (/^\s+(?:tieu|phi)\b/.test(after)) continue
        }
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
          end,
          len: end - start,
          matchedText: textOrig.slice(start, end) || al.aliasOrig,
          hasAt,
        })
      }
    }
  }
  return hits.sort((a, b) => a.index - b.index)
}

const AMT_TERM = '\\d+(?:[.,]\\d+)?\\s*(?:tr|trieu|m|k|nghin|ngan|d|vnd)?'
const AMT_EXPR_RE = new RegExp(
  `((?:\\(\\s*)*${AMT_TERM}(?:\\s*\\))*(?:\\s*[+\\-*/×÷−]\\s*(?:\\(\\s*)*${AMT_TERM}(?:\\s*\\))*)*)`,
  'gi'
)

function extractAmountExpressions(
  textNorm: string,
  excludeRanges: [number, number][] = []
): { value: number; raw: string; start: number; end: number }[] {
  const out: { value: number; raw: string; start: number; end: number }[] = []
  AMT_EXPR_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = AMT_EXPR_RE.exec(textNorm)) !== null) {
    const start = m.index
    const end = start + m[0].length
    if (excludeRanges.some(([rs, re]) => start < re && end > rs)) continue
    const raw = m[1].trim()
    const parsed = parseVnd(raw)
    if (parsed !== null && (parsed >= 1000 || /[a-z]/i.test(raw) || /[+\-*/()×÷−]/.test(raw))) {
      out.push({ value: parsed, raw, start, end })
    }
  }
  return out
}

export function parseQuickTx(
  input: string,
  members: Member[],
  categories: Category[],
  myMemberId: string | null,
  refDate: Date = new Date()
): QuickTxDraft {
  const defaultPayer = (myMemberId && members.some((m) => m.id === myMemberId) ? myMemberId : members[0]?.id) ?? ''
  const allIds = members.map((m) => m.id)
  const defaultDate = formatDateLocal(refDate)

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
      date: defaultDate,
      dateExplicit: false,
      splitMode: 'equal',
      ready: false,
      reason: 'Nhập câu mô tả giao dịch.',
    }
  }

  // 1. Extract natural date BEFORE math expressions so 25/12 is never parsed as 25 / 12
  const dateRes = extractNaturalDate(trimmed, refDate)
  let workOrig = dateRes.cleaned

  // 2. Extract #category hashtag if present
  let categoryId = ''
  const sortedCats = [...categories].sort((a, b) => norm(b.name).length - norm(a.name).length)
  const hashMatch = /(^|\s)#([^\s,]+)/.exec(workOrig)
  if (hashMatch) {
    const tagNorm = norm(hashMatch[2])
    const found =
      sortedCats.find((c) => norm(c.name) === tagNorm) ??
      sortedCats.find((c) => norm(c.name).replace(/\s+/g, '').includes(tagNorm))
    if (found) {
      categoryId = found.id
      const s = hashMatch.index + hashMatch[1].length
      const e = hashMatch.index + hashMatch[0].length
      workOrig = (workOrig.slice(0, s) + ' ' + workOrig.slice(e)).replace(/\s+/g, ' ').trim()
    }
  }

  const textNorm = norm(workOrig)

  // 3. Detect kind
  let kind: TxKind = 'expense'
  if (/\b(tra no|ck tra|tra lai|chuyen tra)\b/.test(textNorm)) {
    kind = 'repayment'
  } else if (/\b(cho\s+.+\s+(?:muon|vay)|muon|vay)\b/.test(textNorm)) {
    kind = 'loan'
  }

  // 4. Detect member mentions
  const hits = findMembersInText(workOrig, textNorm, members)
  let payerId = defaultPayer
  let otherId = ''
  let participantIds = allIds
  let splitMode: 'equal' | 'custom' | 'ratio' = 'equal'
  let shares: Share[] | undefined
  let customAmounts: Record<string, number> | undefined
  let ratios: Record<string, number> | undefined
  const consumedRanges: [number, number][] = []
  let customConflictReason: string | undefined
  let amount: number | null = null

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
    const payerHit = payVerb ? hits.find((h) => h.index < payVerb.index) : undefined
    if (payerHit) payerId = payerHit.member.id

    // 4a. Check inline ratios: "An x2 Bình x1" or "An 2 phần Bình 1 phần"
    const ratioPairs: { memberId: string; weight: number; start: number; end: number }[] = []
    for (const h of hits) {
      const tail = textNorm.slice(h.end)
      const rMatch = /^(?:\s*(?:x|\*|×)\s*(\d+(?:[.,]\d+)?)|\s+(\d+(?:[.,]\d+)?)\s*(?:phan|suat))(?=$|[^a-z0-9])/i.exec(tail)
      if (rMatch) {
        const w = Number((rMatch[1] ?? rMatch[2]).replace(',', '.'))
        if (Number.isFinite(w) && w > 0) {
          ratioPairs.push({ memberId: h.member.id, weight: w, start: h.index, end: h.end + rMatch[0].length })
        }
      }
    }

    if (ratioPairs.length >= 2) {
      splitMode = 'ratio'
      ratios = {}
      for (const rp of ratioPairs) {
        ratios[rp.memberId] = rp.weight
        consumedRanges.push([rp.start, rp.end])
      }
      participantIds = [...new Set(ratioPairs.map((rp) => rp.memberId))]
    } else {
      // 4b. Check inline custom amounts: "An 120k Bình 80k" (skip payer mention right before pay verb)
      const customPairs: { memberId: string; amount: number; start: number; end: number }[] = []
      for (const h of hits) {
        if (payerHit && h.index === payerHit.index) continue
        const tail = textNorm.slice(h.end)
        if (/^\s*(?:tra|chi|mua|thanh toan|ung)\b/.test(tail)) continue
        const cMatch = new RegExp(`^(?:\\s*[:=]\\s*|\\s+)(${AMT_TERM}(?:\\s*[+\\-*/×÷−]\\s*${AMT_TERM})*)(?=$|[\\s,;])`, 'i').exec(tail)
        if (cMatch) {
          const val = parseVnd(cMatch[1].trim())
          if (val !== null && (val >= 1000 || /[a-z]/i.test(cMatch[1]))) {
            customPairs.push({ memberId: h.member.id, amount: val, start: h.index, end: h.end + cMatch[0].length })
          }
        }
      }

      if (customPairs.length >= 2) {
        splitMode = 'custom'
        customAmounts = {}
        let sum = 0
        for (const cp of customPairs) {
          customAmounts[cp.memberId] = (customAmounts[cp.memberId] ?? 0) + cp.amount
          sum += cp.amount
          consumedRanges.push([cp.start, cp.end])
        }
        participantIds = [...new Set(customPairs.map((cp) => cp.memberId))]
        shares = participantIds.map((memberId) => ({ memberId, amount: customAmounts![memberId] }))

        const outerAmts = extractAmountExpressions(textNorm, consumedRanges)
        if (outerAmts.length > 0) {
          amount = outerAmts[0].value
          consumedRanges.push([outerAmts[0].start, outerAmts[0].end])
          if (sum !== amount) {
            customConflictReason = `Tổng các phần (${formatVnd(sum)}) lệch ${formatVnd(Math.abs(amount - sum))} so với tổng ${formatVnd(amount)}.`
          }
        } else {
          amount = sum
        }
      } else {
        // 4c. Standard equal split keywords
        const exclKw = /\b(tru|khong tinh|ko tinh|bo)\b/.exec(textNorm)
        const inclKw = /\b(cho|cung|gom|chia)\b/.exec(textNorm)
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
    }
  }

  // 5. Extract main amount expression if not already resolved by custom split
  let amtMatchStr = ''
  if (amount === null) {
    const amts = extractAmountExpressions(textNorm, consumedRanges)
    if (amts.length > 0) {
      amount = amts[0].value
      amtMatchStr = amts[0].raw
      consumedRanges.push([amts[0].start, amts[0].end])
    }
  }

  if (splitMode === 'ratio' && ratios && amount !== null) {
    const weights = participantIds.map((memberId) => ({ memberId, weight: ratios![memberId] ?? 1 }))
    shares = splitWeighted(amount, weights, payerId)
  }

  // 6. Fallback category match in text if not specified via #tag
  if (kind === 'expense' && !categoryId) {
    for (const c of sortedCats) {
      const cn = norm(c.name)
      if (cn && textNorm.includes(cn)) {
        categoryId = c.id
        break
      }
    }
  }

  // 7. Build clean note by removing consumed spans, member names, and filler verbs
  let note = workOrig
  if (consumedRanges.length > 0) {
    const sorted = [...consumedRanges].sort((a, b) => b[0] - a[0])
    for (const [s, e] of sorted) {
      note = (note.slice(0, s) + ' ' + note.slice(e)).trim()
    }
  } else if (amtMatchStr) {
    const idx = norm(note).indexOf(amtMatchStr)
    if (idx >= 0) {
      note = (note.slice(0, idx) + ' ' + note.slice(idx + amtMatchStr.length)).trim()
    }
  }
  for (const h of hits) {
    const re = new RegExp(`(^|\\s)${escapeRegExp(h.matchedText)}(?=$|[\\s,;])`, 'gi')
    note = note.replace(re, ' ')
  }
  note = note
    .replace(/(^|\s)(trả nợ|ck trả|cho|mượn|vay|trả|chi(?!\s+(?:tiêu|phí)\b)|mua|thanh toán|ứng|trừ|không tính|ko tính|cùng|gồm|chia)(?=$|[\s,;])/gi, ' ')
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // 8. Readiness check
  let ready = true
  let reason: string | undefined
  if (customConflictReason) {
    ready = false
    reason = customConflictReason
  } else if (amount === null) {
    ready = false
    reason = 'Chưa nhận diện được số tiền (VD: 150k, 45k*3 + 20k).'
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
    date: dateRes.date,
    dateExplicit: dateRes.explicit,
    splitMode,
    shares,
    customAmounts,
    ratios,
    ready,
    reason,
  }
}

export function parseQuickBatchTxs(
  input: string,
  members: Member[],
  categories: Category[],
  myMemberId: string | null,
  refDate: Date = new Date()
): QuickBatchTxLine[] {
  const lines = input.split(/\r?\n/)
  const out: QuickBatchTxLine[] = []
  lines.forEach((rawLine, idx) => {
    const raw = rawLine.trim()
    if (!raw) return
    out.push({
      lineIndex: idx,
      raw,
      draft: parseQuickTx(raw, members, categories, myMemberId, refDate),
    })
  })
  return out
}

export function parseQuickBatchItems(input: string, members: Member[]): QuickBatchItemLine[] {
  const allIds = members.map((m) => m.id)
  const lines = input.split(/\r?\n/)
  const out: QuickBatchItemLine[] = []

  lines.forEach((rawLine, idx) => {
    const raw = rawLine.trim()
    if (!raw) return
    const textNorm = norm(raw)
    const amts = extractAmountExpressions(textNorm)
    const amount = amts.length > 0 ? amts[0].value : null
    const hits = findMembersInText(raw, textNorm, members)

    let memberIds = allIds
    const exclKw = /\b(tru|khong tinh|ko tinh|bo)\b/.exec(textNorm)
    if (exclKw) {
      const excluded = hits.filter((h) => h.index > exclKw.index).map((h) => h.member.id)
      if (excluded.length > 0) memberIds = allIds.filter((id) => !excluded.includes(id))
    } else if (hits.length > 0) {
      memberIds = [...new Set(hits.map((h) => h.member.id))]
    }

    let name = raw
    if (amts.length > 0) {
      name = (name.slice(0, amts[0].start) + ' ' + name.slice(amts[0].end)).trim()
    }
    for (const h of hits) {
      const re = new RegExp(`(^|\\s)${escapeRegExp(h.matchedText)}(?=$|[\\s,;])`, 'gi')
      name = name.replace(re, ' ')
    }
    name = name
      .replace(/(^|\s)(trừ|không tính|ko tính|cho|cùng|gồm|chia)(?=$|[\s,;])/gi, ' ')
      .replace(/[,;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    const ready = amount !== null && memberIds.length > 0
    out.push({
      lineIndex: idx,
      raw,
      name: name || `Món ${out.length + 1}`,
      amount,
      memberIds,
      ready,
      reason: amount === null ? 'Chưa có giá món (VD: 150k).' : memberIds.length === 0 ? 'Chưa có người ăn.' : undefined,
    })
  })

  return out
}
