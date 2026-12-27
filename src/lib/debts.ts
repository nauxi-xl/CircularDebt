import type { Arrow, ArrowAdjustment, DebtEntry, DebtMode, Tx } from '../types'

export function balances(txs: Tx[]): Record<string, number> {
  const b: Record<string, number> = {}
  for (const t of txs) {
    b[t.payerId] = (b[t.payerId] ?? 0) + t.amount
    for (const s of t.shares) b[s.memberId] = (b[s.memberId] ?? 0) - s.amount
  }
  return b
}

function entriesOf(txs: Tx[]): DebtEntry[] {
  const out: DebtEntry[] = []
  for (const t of txs) {
    for (const s of t.shares) {
      if (s.memberId === t.payerId || s.amount <= 0) continue
      out.push({
        txId: t.id,
        kind: t.kind,
        categoryId: t.categoryId,
        note: t.note,
        from: s.memberId,
        to: t.payerId,
        amount: s.amount,
        original: s.amount,
        date: t.date,
        createdAt: t.createdAt,
        isNettingSettlement: t.isNettingSettlement,
      })
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt) || x.txId.localeCompare(y.txId))
}

const sum = (es: DebtEntry[]) => es.reduce((s, e) => s + e.amount, 0)

export interface EdgeRef {
  from: string
  to: string
}

export interface PairwiseStep {
  a: string
  b: string
  abAmount: number
  baAmount: number
  cancelled: number
  flowSaved: number
  netFrom: string
  netTo: string
  netAmount: number
  overpaymentAmount?: number
}

export interface NettingCycle {
  index: number
  path: string[]
  edges: EdgeRef[]
  amount: number
  edgeCount: number
  flowSaved: number
}

export interface BridgeStep {
  index: number
  from: string
  via: string
  to: string
  amount: number
  flowSaved: number
  edgesBefore: EdgeRef[]
  edgeAfter: EdgeRef
}

export interface NettingExplanation {
  rawArrows: Arrow[]
  pairwiseArrows: Arrow[]
  netArrows: Arrow[]
  pairwiseSteps: PairwiseStep[]
  cycles: NettingCycle[]
  bridges: BridgeStep[]
  rawTotal: number
  pairwiseTotal: number
  netTotal: number
  stage1FlowSaved: number
  stage2FlowSaved: number
  stage3FlowSaved: number
  savedAmount: number
  savedTransfers: number
}

export interface DebtAnalysis {
  balances: Record<string, number>
  rawArrows: Arrow[]
  pairwiseArrows: Arrow[]
  minimalArrows: Arrow[]
  explanation: NettingExplanation
}

export function analyzeDebts(txs: Tx[]): DebtAnalysis {
  const bal = balances(txs)
  const entries = entriesOf(txs)

  // Stage 0: Raw entries
  const rawArrows: Arrow[] = entries.map((e) => ({
    from: e.from,
    to: e.to,
    amount: e.amount,
    entries: [e],
    directEntries: [e],
    counterEntries: [],
    adjustments: [],
  }))

  // Stage 1: Pairwise netting (preserves cycles & middlemen)
  const pairs = new Map<string, DebtEntry[]>()
  for (const e of entries) {
    const key = [e.from, e.to].sort().join('|')
    const list = pairs.get(key)
    if (list) list.push(e)
    else pairs.set(key, [e])
  }

  const pairwiseArrows: Arrow[] = []
  const pairwiseSteps: PairwiseStep[] = []
  const pairwiseByEdge = new Map<string, Arrow>()

  for (const es of pairs.values()) {
    const [u, v] = [es[0].from, es[0].to].sort()
    const uv = es.filter((e) => e.from === u)
    const vu = es.filter((e) => e.from === v)
    const uvAmt = sum(uv)
    const vuAmt = sum(vu)
    const cancelled = Math.min(uvAmt, vuAmt)
    const diff = uvAmt - vuAmt

    const netFrom = diff >= 0 ? u : v
    const netTo = diff >= 0 ? v : u
    const netAmount = Math.abs(diff)
    const directEntries = diff >= 0 ? uv : vu
    const counterEntries = diff >= 0 ? vu : uv

    // Detect overpayment reversal: netTo made repayments (entries netFrom -> netTo) exceeding netTo's debts
    let overpaymentAmount: number | undefined
    if (netAmount > 0) {
      const repayDirect = sum(directEntries.filter((e) => e.kind === 'repayment'))
      const nonRepayDirect = sum(directEntries.filter((e) => e.kind !== 'repayment'))
      if (repayDirect > 0 && netAmount > nonRepayDirect) {
        overpaymentAmount = netAmount - nonRepayDirect
      }
    }

    if (cancelled > 0) {
      pairwiseSteps.push({
        a: u,
        b: v,
        abAmount: uvAmt,
        baAmount: vuAmt,
        cancelled,
        flowSaved: cancelled * 2,
        netFrom,
        netTo,
        netAmount,
        overpaymentAmount,
      })
    }

    if (netAmount > 0) {
      const arrow: Arrow = {
        from: netFrom,
        to: netTo,
        amount: netAmount,
        entries: es,
        directEntries,
        counterEntries,
        adjustments: [],
        overpaymentAmount,
      }
      pairwiseArrows.push(arrow)
      pairwiseByEdge.set(`${netFrom}->${netTo}`, arrow)
    }
  }

  // Clone into directed weighted adjacency map for Stage 2 & Stage 3
  const adj = new Map<string, Map<string, number>>()
  const edgeAdj = new Map<string, ArrowAdjustment[]>()
  const addAdj = (from: string, to: string, a: ArrowAdjustment) => {
    const k = `${from}->${to}`
    const list = edgeAdj.get(k)
    if (list) list.push(a)
    else edgeAdj.set(k, [a])
  }
  const setWeight = (u: string, v: string, amt: number) => {
    let m = adj.get(u)
    if (!m) {
      m = new Map()
      adj.set(u, m)
    }
    if (amt <= 0) m.delete(v)
    else m.set(v, amt)
  }

  for (const a of pairwiseArrows) {
    setWeight(a.from, a.to, a.amount)
  }

  // Stage 2: Cycle Cancellation
  const cycles: NettingCycle[] = []
  const findCycle = (): string[] | null => {
    const state = new Map<string, 1 | 2>()
    const stack: string[] = []
    const idx = new Map<string, number>()
    const keys = [...adj.keys()].sort()
    const dfs = (u: string): string[] | null => {
      state.set(u, 1)
      idx.set(u, stack.length)
      stack.push(u)
      const neighbors = [...(adj.get(u)?.entries() ?? [])]
        .filter(([, amt]) => amt > 0)
        .sort(([a], [b]) => a.localeCompare(b))
      for (const [v] of neighbors) {
        const st = state.get(v)
        if (st === 1) return [...stack.slice(idx.get(v)!), v]
        if (!st) {
          const hit = dfs(v)
          if (hit) return hit
        }
      }
      stack.pop()
      idx.delete(u)
      state.set(u, 2)
      return null
    }
    for (const u of keys) {
      if (!state.get(u)) {
        const hit = dfs(u)
        if (hit) return hit
      }
    }
    return null
  }

  for (;;) {
    const cyc = findCycle()
    if (!cyc) break
    let minAmt = Infinity
    for (let i = 0; i < cyc.length - 1; i++) {
      minAmt = Math.min(minAmt, adj.get(cyc[i])?.get(cyc[i + 1]) ?? 0)
    }
    if (!Number.isFinite(minAmt) || minAmt <= 0) break
    const stepIndex = cycles.length + 1
    const edges: EdgeRef[] = []
    for (let i = 0; i < cyc.length - 1; i++) {
      const u = cyc[i]
      const v = cyc[i + 1]
      edges.push({ from: u, to: v })
      setWeight(u, v, (adj.get(u)?.get(v) ?? 0) - minAmt)
      addAdj(u, v, { kind: 'cycle', amount: minAmt, path: cyc, stepIndex })
    }
    const edgeCount = cyc.length - 1
    cycles.push({
      index: stepIndex,
      path: cyc,
      edges,
      amount: minAmt,
      edgeCount,
      flowSaved: minAmt * edgeCount,
    })
  }

  // Stage 3: Transitive Bridge Elimination on the remaining DAG
  const bridges: BridgeStep[] = []
  const allNodes = new Set<string>()
  for (const [u, m] of adj) {
    allNodes.add(u)
    for (const v of m.keys()) allNodes.add(v)
  }

  for (;;) {
    let best: { from: string; via: string; to: string; shift: number; score: number } | null = null
    for (const via of [...allNodes].sort()) {
      const outgoing = [...(adj.get(via)?.entries() ?? [])].filter(([, w]) => w > 0)
      if (outgoing.length === 0) continue

      const incoming: [string, number][] = []
      for (const [u, m] of adj) {
        const w = m.get(via) ?? 0
        if (w > 0) incoming.push([u, w])
      }
      if (incoming.length === 0) continue

      for (const [from, w1] of incoming) {
        for (const [to, w2] of outgoing) {
          if (from === to) continue
          const shift = Math.min(w1, w2)
          const hasExistingShortcut = (adj.get(from)?.get(to) ?? 0) > 0 ? 1 : 0
          const exactMatch = w1 === w2 ? 1 : 0
          const score = hasExistingShortcut * 1e15 + exactMatch * 1e13 + shift
          if (
            !best ||
            score > best.score ||
            (score === best.score && `${from}|${via}|${to}` < `${best.from}|${best.via}|${best.to}`)
          ) {
            best = { from, via, to, shift, score }
          }
        }
      }
    }

    if (!best) break
    const { from, via, to, shift } = best
    const stepIndex = bridges.length + 1
    setWeight(from, via, (adj.get(from)?.get(via) ?? 0) - shift)
    setWeight(via, to, (adj.get(via)?.get(to) ?? 0) - shift)
    setWeight(from, to, (adj.get(from)?.get(to) ?? 0) + shift)

    addAdj(from, via, { kind: 'bridge_out', amount: shift, via, to, stepIndex })
    addAdj(via, to, { kind: 'bridge_out', amount: shift, via, to, stepIndex })
    addAdj(from, to, { kind: 'bridge_in', amount: shift, via, stepIndex })

    bridges.push({
      index: stepIndex,
      from,
      via,
      to,
      amount: shift,
      flowSaved: shift,
      edgesBefore: [{ from, to: via }, { from: via, to }],
      edgeAfter: { from, to },
    })
  }

  // Construct final minimalArrows with exact accounting invariant
  const minimalArrows: Arrow[] = []
  for (const [u, m] of [...adj.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (const [v, amount] of [...m.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (amount <= 0) continue
      const base = pairwiseByEdge.get(`${u}->${v}`)
      const adjustments = edgeAdj.get(`${u}->${v}`) ?? []
      const directEntries = base ? base.directEntries : []
      const counterEntries = base ? base.counterEntries : []
      const isIndirect = !base || adjustments.some((a) => a.kind === 'bridge_in')
      minimalArrows.push({
        from: u,
        to: v,
        amount,
        entries: base ? base.entries : [],
        directEntries,
        counterEntries,
        adjustments,
        isIndirect,
        overpaymentAmount: base?.overpaymentAmount,
      })
    }
  }

  const rawTotal = rawArrows.reduce((s, a) => s + a.amount, 0)
  const pairwiseTotal = pairwiseArrows.reduce((s, a) => s + a.amount, 0)
  const netTotal = minimalArrows.reduce((s, a) => s + a.amount, 0)
  const stage1FlowSaved = pairwiseSteps.reduce((s, p) => s + p.flowSaved, 0)
  const stage2FlowSaved = cycles.reduce((s, c) => s + c.flowSaved, 0)
  const stage3FlowSaved = bridges.reduce((s, b) => s + b.flowSaved, 0)

  return {
    balances: bal,
    rawArrows,
    pairwiseArrows,
    minimalArrows,
    explanation: {
      rawArrows,
      pairwiseArrows,
      netArrows: minimalArrows,
      pairwiseSteps,
      cycles,
      bridges,
      rawTotal,
      pairwiseTotal,
      netTotal,
      stage1FlowSaved,
      stage2FlowSaved,
      stage3FlowSaved,
      savedAmount: Math.max(0, rawTotal - netTotal),
      savedTransfers: Math.max(0, pairwiseArrows.length - minimalArrows.length),
    },
  }
}

export function computeArrows(
  txs: Tx[],
  modeOrOpts: DebtMode | { detail: boolean; netting: boolean }
): Arrow[] {
  const res = analyzeDebts(txs)
  if (typeof modeOrOpts === 'string') {
    if (modeOrOpts === 'raw') return res.rawArrows
    if (modeOrOpts === 'pairwise') return res.pairwiseArrows
    return res.minimalArrows
  }
  if (modeOrOpts.netting) return res.minimalArrows
  if (modeOrOpts.detail) return res.rawArrows
  return res.pairwiseArrows
}

export function explainNetting(txs: Tx[]): NettingExplanation {
  return analyzeDebts(txs).explanation
}

export function pairDebtInfo(txs: Tx[], fromId: string, toId: string) {
  const res = analyzeDebts(txs)
  const pwDirect = res.pairwiseArrows.find((a) => a.from === fromId && a.to === toId)?.amount ?? 0
  const pwReverse = res.pairwiseArrows.find((a) => a.from === toId && a.to === fromId)?.amount ?? 0
  const minDirect = res.minimalArrows.find((a) => a.from === fromId && a.to === toId)?.amount ?? 0
  const minReverse = res.minimalArrows.find((a) => a.from === toId && a.to === fromId)?.amount ?? 0
  return {
    pairwiseOwed: pwDirect,
    pairwiseReverse: pwReverse,
    minimalOwed: minDirect,
    minimalReverse: minReverse,
  }
}
