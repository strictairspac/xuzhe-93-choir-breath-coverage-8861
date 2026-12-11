import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { getClientId, readState, writeState, WORKSPACE_KEY } from './storage'
import { beatLabel, ensureProposals, migrateState } from './records'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, RecordEditIntent, Role, SaveCue, SaveResult, Snapshot, State } from './types'

export function createWorkspace() {
  const initial: State = readState() ?? migrateState({ items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' })
  let current: State = initial
  const observers = new Set<() => void>()
  const clientId = getClientId()

  function notify() {
    for (const refresh of observers) refresh()
  }

  /** 始终以 localStorage 中的最新整包为合并基准，避免用本页陈旧快照覆盖另一页。 */
  function fresh(): State {
    return readState() ?? current
  }

  /** 同步落盘并通知本页；localStorage 写入在事件循环内原子完成。 */
  function commit(next: State): string {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  function syncFromStorage() {
    const persisted = readState()
    if (!persisted) return
    current = persisted
    notify()
  }

  // 同一台排练机上的两个登记页：任一页面落盘后，其他页面立即采用最新状态。
  // storage 事件覆盖同源标签页；BroadcastChannel 作为即时通道补充；
  // 重新获得焦点/页面恢复时再兜底重读，避免漏掉事件。
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key === WORKSPACE_KEY) syncFromStorage()
    })
    window.addEventListener('focus', syncFromStorage)
    window.addEventListener('pageshow', syncFromStorage)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') syncFromStorage()
    })
    try {
      const channel = new BroadcastChannel(WORKSPACE_KEY)
      channel.onmessage = () => syncFromStorage()
    } catch {
      /* 不支持 BroadcastChannel 时，storage 事件仍可完成跨页同步 */
    }
  }

  function ok(message: string, cue?: SaveCue): SaveResult {
    return { ok: true, message, cue }
  }
  function fail(error: string): SaveResult {
    return { ok: false, error }
  }

  return {
    state: () => current,
    clientId: () => clientId,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    syncFromStorage,
    role(role: Role) {
      return commit({ ...fresh(), role })
    },
    /**
     * 保存一条记录。编辑器只提交本次改动过的字段（touched），
     * 未触碰的字段一律以磁盘最新记录为准，因此两页并发编辑同一团员也不会互相覆盖。
     * beat 在默认模式下追加为「试唱提议」，不改动谱面定拍。
     */
    save(source: Item, intent: RecordEditIntent = {}): SaveResult {
      const base = fresh()
      if (base.role !== 'operator') return fail('当前身份仅可查看原始记录。')
      const name = source.name.trim()
      const group = source.group.trim()
      if (!name || !group) return fail('请填写记录名称和分组。')
      const values = { ...source.values }
      const error = validateFields(fields, values)
      if (error) return fail(error)

      const touched = new Set(
        intent.touched && intent.touched.length
          ? intent.touched
          : ['name', 'group', 'note', ...fields.map(field => field.key)],
      )
      const now = new Date().toISOString()
      const actor = intent.actor?.trim() || undefined
      const author = intent.proposalAuthor?.trim() || actor
      const sourceLabel = intent.proposalSource?.trim() || undefined
      const proposalNote = intent.proposalNote?.trim() || undefined

      if (!source.id) {
        const beat = Number(values.beat)
        const item: Item = {
          id: crypto.randomUUID(),
          name,
          group,
          values,
          note: source.note,
          rev: 1,
          updatedAt: now,
          updatedBy: clientId,
          proposals: [{
            id: crypto.randomUUID(),
            beat: Number.isFinite(beat) ? beat : 0,
            at: now,
            clientId,
            status: 'score',
            author: author ?? '录入员',
            source: sourceLabel ?? '新增登记',
          }],
        }
        const writeError = commit({ ...base, items: [...base.items, item] })
        return writeError
          ? fail(writeError)
          : ok(`登记成功：已新增记录 ${name}（${beatLabel(item.proposals?.[0]?.beat ?? 0)} · 定谱），结果已在本页显示并同步到其他登记页。`, {
            itemId: item.id, itemName: name, beat: Number.isFinite(beat) ? beat : 0, status: 'score',
            author: author ?? '录入员', source: sourceLabel ?? '新增登记',
          })
      }

      const existing = base.items.find(item => item.id === source.id)
      if (!existing) return fail('这条记录已在其他登记页被删除，请刷新名单后再编辑。')

      const proposals = ensureProposals(existing).map(proposal => ({ ...proposal }))
      const merged: Item = {
        ...existing,
        name: touched.has('name') ? name : existing.name,
        group: touched.has('group') ? group : existing.group,
        note: touched.has('note') ? source.note : existing.note,
        values: { ...existing.values },
        proposals,
        rev: (existing.rev ?? 1) + 1,
        updatedAt: now,
        updatedBy: clientId,
      }

      // 除拍位外的字段按 touched 增量合并。
      for (const field of fields) {
        if (field.key !== 'beat' && touched.has(field.key)) merged.values[field.key] = values[field.key]
      }

      const cues: string[] = []
      let cue: SaveCue | undefined
      const beatTouched = touched.has('beat')
      const draftBeat = Number(values.beat)
      const beatMode = intent.beatMode === 'score' ? 'score' : 'proposal'

      if (beatTouched && Number.isFinite(draftBeat)) {
        const canonicalBeat = Number(merged.values.beat)
        if (beatMode === 'score') {
          // 直接订正谱面 / 指挥当场定谱：权威拍位更新，旧定谱提议归档。
          merged.values.beat = draftBeat
          for (const proposal of proposals) {
            if (proposal.status === 'score' || proposal.status === 'finalized') proposal.status = 'superseded'
          }
          proposals.push({
            id: crypto.randomUUID(), beat: draftBeat, at: now, clientId, status: 'finalized',
            author: author ?? '录入员', source: sourceLabel ?? '谱面订正', note: proposalNote,
          })
          cues.push(`${name} 的谱面定拍已订正为${beatLabel(draftBeat)}`)
          cue = { itemId: merged.id, itemName: name, beat: draftBeat, status: 'finalized', author, source: sourceLabel }
        } else {
          // 排练试唱：两份拍位提议各自追加保留，谱面第 2 拍维持定谱，等指挥回来选定。
          const duplicate = proposals.find(proposal =>
            proposal.status === 'trial'
            && proposal.beat === draftBeat
            && (proposal.author ?? '') === (author ?? '')
            && (proposal.source ?? '') === (sourceLabel ?? ''))
          if (duplicate) {
            duplicate.at = now
            duplicate.clientId = clientId
            if (proposalNote) duplicate.note = proposalNote
          } else {
            proposals.push({
              id: crypto.randomUUID(), beat: draftBeat, at: now, clientId, status: 'trial',
              author, source: sourceLabel, note: proposalNote,
            })
          }
          const canonical = Number.isFinite(canonicalBeat) ? canonicalBeat : draftBeat
          cues.push(`${name} 的${beatLabel(draftBeat)}已留存为试唱提议，谱面定拍仍为${beatLabel(canonical)}`)
          cue = { itemId: merged.id, itemName: name, beat: draftBeat, status: 'trial', author, source: sourceLabel }
        }
      }

      const next: State = { ...base, items: base.items.map(item => (item.id === merged.id ? merged : item)) }
      const writeError = commit(next)
      if (writeError) return fail(writeError)

      const noteChanged = touched.has('note') && source.note.trim() !== (existing.note ?? '').trim()
      const notePart = noteChanged ? `，备注“${source.note.trim()}”已保存` : ''
      const cuePart = cues.length ? '；' + cues.join('；') : ''
      return ok(`登记成功${notePart}${cuePart}。本次登记结果已显示，共 ${next.items.length} 条记录在册，并已同步到另一登记页。`, cue)
    },
    /** 指挥在提议清单上选定一个拍位作为谱面定拍。 */
    finalizeProposal(itemId: string, proposalId: string): SaveResult {
      const base = fresh()
      if (base.role === 'reader') return fail('访客身份不能定谱，请切换为录入员或复核员。')
      const item = base.items.find(candidate => candidate.id === itemId)
      if (!item) return fail('这条记录已不存在，请刷新名单。')
      const target = (item.proposals ?? []).find(proposal => proposal.id === proposalId)
      if (!target) return fail('这份拍位提议已不存在，请刷新名单。')
      if (target.status === 'finalized') return ok(`${item.name} 的${beatLabel(target.beat)}当前就是定谱拍。`)

      const now = new Date().toISOString()
      const proposals = ensureProposals(item).map(proposal => ({ ...proposal }))
      for (const proposal of proposals) {
        if (proposal.id === target.id) proposal.status = 'finalized'
        else if (proposal.status === 'score' || proposal.status === 'finalized') proposal.status = 'superseded'
      }
      const merged: Item = {
        ...item,
        values: { ...item.values, beat: target.beat },
        proposals,
        rev: (item.rev ?? 1) + 1,
        updatedAt: now,
        updatedBy: clientId,
      }
      const next: State = { ...base, items: base.items.map(candidate => (candidate.id === itemId ? merged : candidate)) }
      const writeError = commit(next)
      if (writeError) return fail(writeError)
      return ok(`指挥已定谱：${item.name} 采用${beatLabel(target.beat)}；第 3、4 拍等其他提议保留为试唱记录，可供对照。`)
    },
    remove(id: string) {
      const base = fresh()
      if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...base, items: base.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      const base = fresh()
      if (base.role === 'reader') return '访客仅可查看已有结论。'
      const items = base.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...base, runs: [run, ...base.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      const base = fresh()
      if (base.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!base.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (base.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...base.handoffs]
      return commit({ ...base, handoffs })
    },
  }
}

export const workspace = createWorkspace()
