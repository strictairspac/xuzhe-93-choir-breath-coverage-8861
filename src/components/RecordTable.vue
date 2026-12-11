<script setup lang="ts">
import type { Field, Item } from '../core/types'
import BeatProposalCell from './BeatProposalCell.vue'

defineProps<{ items: Item[]; fields: Field[]; editable: boolean; canFinalize?: boolean; highlightId?: string }>()
defineEmits<{ edit: [item: Item]; finalize: [item: Item, proposalId: string] }>()
</script>

<template>
  <div v-if="!items.length" class="empty">没有符合条件的记录。请调整搜索或分组。</div>
  <div v-else class="table-scroll"><table aria-label="业务记录" data-testid="records-table">
    <thead><tr><th scope="col">记录名称</th><th scope="col">分组</th>
      <th v-for="field in fields" :key="field.key" scope="col">{{ field.label }} <small v-if="field.unit">{{ field.unit }}</small></th>
      <th scope="col">拍位提议（定谱 / 试唱）</th>
      <th scope="col">备注</th><th v-if="editable" scope="col">操作</th>
    </tr></thead>
    <tbody><tr
      v-for="item in items"
      :key="item.id"
      :data-record-id="item.id"
      :data-last-saved="item.id === highlightId ? 'true' : undefined"
      :class="{ 'row-flash': item.id === highlightId }"
    >
      <th scope="row">{{ item.name }}</th><td>{{ item.group }}</td>
      <td v-for="field in fields" :key="field.key" :title="field.key === 'beat' ? '当前谱面定拍；排练新拍位见右侧提议' : undefined">{{ item.values[field.key] }}</td>
      <td class="proposal-cell-col">
        <BeatProposalCell :item="item" :can-finalize="!!canFinalize" @finalize="proposalId => $emit('finalize', item, proposalId)" />
      </td>
      <td class="note-cell">{{ item.note || '—' }}</td>
      <td v-if="editable"><AppButton class="small-button" :aria-label="'编辑 ' + item.name" :data-testid="`edit-record-${item.id}`" @click="$emit('edit', item)">编辑</AppButton></td>
    </tr></tbody>
  </table></div>
</template>
