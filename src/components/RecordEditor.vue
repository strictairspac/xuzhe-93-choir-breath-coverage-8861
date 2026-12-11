<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { fields } from '../domain/records'
import { getActor } from '../core/storage'
import type { Item, RecordEditIntent, SaveResult } from '../core/types'
import FieldInput from './FieldInput.vue'

const props = defineProps<{
  source: Item
  actor?: string
  onSave: (item: Item, intent: RecordEditIntent) => SaveResult
  onRemove: (id: string) => string
}>()
const emit = defineEmits<{ close: [] }>()
const item = ref({ ...props.source, values: { ...props.source.values } })
const confirm = ref(false)
const error = ref('')
const dialog = ref<HTMLElement>()
const touched = new Set<string>()
const beatMode = ref<'proposal' | 'score'>('proposal')
const proposalAuthor = ref(props.actor ?? getActor() ?? '')
const proposalSource = ref('')
const proposalNote = ref('')
let previous: HTMLElement | null
onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  dialog.value?.querySelector('input')?.focus()
})
onBeforeUnmount(() => { previous?.focus() })

function mark(key: string) {
  touched.add(key)
}
function onFieldChange(key: string, value: string | number) {
  item.value.values[key] = value
  touched.add(key)
}
function submit() {
  const result = props.onSave(item.value, {
    touched: [...touched],
    beatMode: beatMode.value,
    proposalAuthor: proposalAuthor.value,
    proposalSource: proposalSource.value,
    proposalNote: proposalNote.value,
    actor: props.actor ?? '',
  })
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
function remove() {
  const message = props.onRemove(item.value.id)
  if (message) error.value = message
  else emit('close')
}
</script>

<template>
  <div class="edit-layer" @keydown.esc="$emit('close')">
    <section ref="dialog" class="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="editor-heading" data-testid="record-editor">
      <div class="editor-title"><h2 id="editor-heading">{{ source.id ? '编辑记录' : '新增记录' }}</h2><AppButton data-testid="editor-close" @click="$emit('close')">关闭</AppButton></div>
      <form class="form-grid" novalidate @submit.prevent="submit">
        <label class="field"><span>记录名称</span><input v-model="item.name" name="name" data-testid="record-name" @input="mark('name')" /></label>
        <label class="field"><span>记录分组</span><input v-model="item.group" name="group" data-testid="record-group" @input="mark('group')" /></label>
        <div class="form-grid compact"><FieldInput v-for="field in fields" :key="field.key" :field="field"
          :value="item.values[field.key] ?? ''" @change="onFieldChange(field.key, $event)" /></div>
        <label class="field"><span>备注</span><textarea v-model="item.note" name="note" rows="2" data-testid="record-note" @input="mark('note')" /></label>

        <fieldset v-if="source.id" class="proposal-edit">
          <legend>拍位登记方式</legend>
          <label class="field"><span>改动上方「换气起点」后如何保存</span>
            <select v-model="beatMode" name="beat-mode" data-testid="beat-mode">
              <option value="proposal">登记为试唱提议（谱面定拍不变，留待指挥定谱）</option>
              <option value="score">直接订正谱面定拍（指挥定谱 / 纠错）</option>
            </select>
          </label>
          <div class="form-grid compact">
            <label class="field"><span>提议署名（选填）</span>
              <input v-model="proposalAuthor" name="proposal-author" placeholder="如：领唱 / 伴奏 / 指挥" data-testid="proposal-author" />
            </label>
            <label class="field"><span>拍位依据（选填）</span>
              <select v-model="proposalSource" name="proposal-source" data-testid="proposal-source">
                <option value="">不标注</option>
                <option value="声部试唱">声部试唱</option>
                <option value="钢琴过门">钢琴过门</option>
                <option value="指挥定谱">指挥定谱</option>
                <option value="其他">其他</option>
              </select>
            </label>
          </div>
          <p class="editor-hint">默认方式下，新拍位只追加为一份「试唱提议」：另一登记页的拍位、备注和已有订正都会保留，指挥回来可在名单中直接定谱。</p>
        </fieldset>

        <p v-if="error" class="feedback" role="alert" data-testid="editor-error">{{ error }}</p>
        <div class="actions action-row">
          <AppButton primary type="submit" data-testid="save-record">保存记录</AppButton>
          <AppButton v-if="source.id" data-testid="delete-record" @click="confirm ? remove() : (confirm = true)">{{ confirm ? '确认删除' : '删除记录' }}</AppButton>
        </div>
      </form>
    </section>
  </div>
</template>
