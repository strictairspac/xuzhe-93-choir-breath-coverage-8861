<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { beatLabel, proposalStatusLabel, groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import { getActor, setActor } from '../core/storage'
import type { BeatProposal, Item, RecordEditIntent, SaveCue, SaveResult } from '../core/types'
import { fields } from '../domain/records'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import RecordTable from '../components/RecordTable.vue'
import RecordEditor from '../components/RecordEditor.vue'

const app = useWorkspace()
const query = ref('')
const group = ref('')
const edited = ref<Item>()
const actor = ref(getActor())
const notice = ref<{ id: number; kind: 'success' | 'error'; text: string }>()
const highlightId = ref('')
/** 本页最近一次保存产生的提示（保证伴奏页先看到自己刚登记的第 4 拍）。 */
const localCue = ref<SaveCue>()

const editable = computed(() => app.state.role === 'operator')
const canFinalize = computed(() => app.state.role !== 'reader')
const visible = computed(() => matchingRecords(app.state.items, query.value, group.value))

/** 全站点最新一份试唱提议，作为刷新/其他页面上的临时提示兜底。 */
const globalCue = computed<SaveCue | undefined>(() => {
  let best: { item: Item; proposal: BeatProposal } | undefined
  for (const item of app.state.items) {
    for (const proposal of item.proposals ?? []) {
      if (proposal.status !== 'trial') continue
      if (!best || proposal.at > best.proposal.at) best = { item, proposal }
    }
  }
  if (!best) return undefined
  return {
    itemId: best.item.id, itemName: best.item.name, beat: best.proposal.beat,
    status: best.proposal.status, author: best.proposal.author, source: best.proposal.source,
  }
})
const cue = computed(() => localCue.value ?? globalCue.value)
function cueStatusText(value: SaveCue) {
  return value.status === 'trial' ? '试唱' : proposalStatusLabel(value.status)
}

function chooseActor(event: Event) {
  actor.value = (event.target as HTMLSelectElement).value
  setActor(actor.value)
}
function showNotice(result: SaveResult) {
  notice.value = { id: Date.now() + Math.random(), kind: result.ok ? 'success' : 'error', text: result.ok ? result.message : result.error }
}
function handleSave(item: Item, intent: RecordEditIntent): SaveResult {
  const result = workspace.save(item, { ...intent, actor: intent.actor ?? actor.value })
  showNotice(result)
  if (result.ok) {
    highlightId.value = item.id || app.state.items[app.state.items.length - 1]?.id || ''
    if (result.cue) localCue.value = result.cue
  }
  return result
}
function handleRemove(id: string) {
  const error = workspace.remove(id)
  if (error) {
    notice.value = { id: Date.now() + Math.random(), kind: 'error', text: error }
  } else {
    notice.value = { id: Date.now() + Math.random(), kind: 'success', text: '记录已删除，并已同步到其他登记页。' }
    edited.value = undefined
  }
  return error
}
function handleFinalize(item: Item, proposalId: string) {
  const result = workspace.finalizeProposal(item.id, proposalId)
  showNotice(result)
  if (result.ok) {
    highlightId.value = item.id
    const target = app.state.items.find(candidate => candidate.id === item.id)?.proposals?.find(p => p.id === proposalId)
    if (target) {
      localCue.value = { itemId: item.id, itemName: item.name, beat: target.beat, status: target.status, author: target.author, source: target.source }
    }
  }
}
function closeEditor() {
  edited.value = undefined
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[1]" hint="筛选本批资料。演算可直接引用这里的记录。">
      <AppButton v-if="editable" primary data-testid="add-record" @click="edited = emptyRecord(fields)">新增记录</AppButton>
    </SectionHead>

    <div
      v-if="notice"
      :key="notice.id"
      class="save-notice"
      :class="notice.kind"
      role="status"
      aria-live="polite"
      data-testid="save-notice"
      :data-kind="notice.kind"
    >
      <span class="notice-mark" aria-hidden="true">{{ notice.kind === 'success' ? '✓' : '!' }}</span>
      <div class="notice-body">
        <strong>{{ notice.kind === 'success' ? '本次登记结果' : '登记未保存' }}</strong>
        <p data-testid="save-notice-text">{{ notice.text }}</p>
      </div>
      <button class="notice-close" type="button" aria-label="关闭登记结果提示" @click="notice = undefined">×</button>
    </div>

    <div v-if="cue" class="cue-banner" :data-status="cue.status" data-testid="rehearsal-cue">
      <span class="cue-tag">{{ cue.status === 'trial' ? '临时提示' : '定谱提示' }}</span>
      <p>
        {{ cue.itemName }} · {{ beatLabel(cue.beat) }} {{ cueStatusText(cue) }}<template v-if="cue.source">（{{ cue.source }}）</template>
        <template v-if="cue.author"> · 登记：{{ cue.author }}</template>
        。<template v-if="cue.status === 'trial'">请在两拍（1 秒）内给出入口提示，避免错过换气入口。</template>
        <template v-else>该拍已经指挥定为谱面拍，名单与演算均以它为准。</template>
      </p>
    </div>

    <section class="panel">
      <div class="register-bar">
        <label class="actor-picker"><span>本登记页身份</span>
          <select :value="actor" data-testid="actor-select" aria-label="选择本登记页身份" @change="chooseActor">
            <option value="">未署名</option>
            <option value="领唱">领唱</option>
            <option value="伴奏">伴奏</option>
            <option value="指挥">指挥</option>
            <option value="录入员">录入员</option>
          </select>
        </label>
        <p class="register-legend">两个登记页共享同一批记录并实时同步：备注订正按字段合并；改动拍位默认追加「试唱提议」，第 2 拍等谱面定拍不受影响，指挥回来可逐条定谱。</p>
        <small class="sync-state" data-testid="sync-state">● 已同步 · {{ app.state.items.length }} 条记录在册</small>
      </div>
      <div class="filters">
        <label class="field"><span>搜索记录</span><input v-model="query" type="search" name="search" placeholder="名称、分组、备注或字段值" data-testid="record-search" /></label>
        <label class="field"><span>分组</span><select v-model="group"><option value="">全部分组</option>
          <option v-for="name in groupNames(app.state.items)" :key="name">{{ name }}</option></select>
        </label>
        <small>{{ visible.length }} / {{ app.state.items.length }} 条</small>
      </div>
      <RecordTable
        :items="visible"
        :fields="fields"
        :editable="editable"
        :can-finalize="canFinalize"
        :highlight-id="highlightId"
        @edit="edited = $event"
        @finalize="handleFinalize"
      />
    </section>
    <RecordEditor
      v-if="edited && editable"
      :source="edited"
      :actor="actor"
      :on-save="handleSave"
      :on-remove="handleRemove"
      @close="closeEditor"
    />
  </main>
</template>
