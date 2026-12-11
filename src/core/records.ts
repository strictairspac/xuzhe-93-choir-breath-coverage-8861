import type { BeatProposal, BeatProposalStatus, Item, State } from './types'

export function groupNames(items: Item[]): string[] {
  return [...new Set(items.map(item => item.group))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

/** 拍位显示：整数拍不带小数，0.25 步进的拍位保留必要小数。 */
export function formatBeat(beat: number | string | undefined | null): string {
  const value = typeof beat === 'number' ? beat : Number(beat)
  if (!Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}

export function beatLabel(beat: number | string | undefined | null): string {
  return `第${formatBeat(beat)}拍`
}

export function proposalStatusLabel(status: BeatProposalStatus): string {
  switch (status) {
    case 'score':
      return '定谱（谱面）'
    case 'finalized':
      return '已定谱'
    case 'superseded':
      return '原谱面'
    default:
      return '试唱（待指挥定谱）'
  }
}

const SEED_AT = '2026-12-11T08:00:00+08:00'

/** 把旧版单拍记录补齐为“谱面定拍 + 提议史”模型；幂等。 */
export function ensureProposals(item: Item): BeatProposal[] {
  if (Array.isArray(item.proposals) && item.proposals.length) return item.proposals
  const beat = Number(item.values?.beat)
  const proposal: BeatProposal = {
    id: `score-${item.id}`,
    beat: Number.isFinite(beat) ? beat : 0,
    at: SEED_AT,
    clientId: 'score',
    status: 'score',
    author: '谱面',
    source: '初始谱面标注',
  }
  return [proposal]
}

export function migrateItem(item: Item): Item {
  const proposals = ensureProposals(item)
  const rev = typeof item.rev === 'number' && item.rev > 0 ? item.rev : 1
  return { ...item, proposals, rev }
}

export function migrateState(state: State): State {
  return { ...state, items: state.items.map(migrateItem) }
}

/** 当前生效的定谱拍提议（score 或 finalized），没有则取第一条。 */
export function activeScoreProposal(item: Item): BeatProposal | undefined {
  const proposals = item.proposals ?? []
  return proposals.find(p => p.status === 'finalized')
    ?? proposals.find(p => p.status === 'score')
    ?? proposals[0]
}

export function matchingRecords(items: Item[], query: string, group: string) {
  const term = query.trim().toLocaleLowerCase()
  return items.filter(item => {
    const proposalText = (item.proposals ?? []).flatMap(p => [
      String(p.beat), formatBeat(p.beat), beatLabel(p.beat), p.status, proposalStatusLabel(p.status), p.author ?? '', p.source ?? '', p.note ?? '',
    ])
    const content = [item.id, item.name, item.group, item.note, ...Object.values(item.values), ...proposalText]
    return (!group || item.group === group) && content.some(value => String(value).toLocaleLowerCase().includes(term))
  })
}
