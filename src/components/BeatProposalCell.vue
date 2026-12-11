<script setup lang="ts">
import { computed } from 'vue'
import type { Item } from '../core/types'
import { beatLabel, proposalStatusLabel } from '../core/records'

const props = defineProps<{ item: Item; canFinalize: boolean }>()
const emit = defineEmits<{ finalize: [proposalId: string] }>()

const proposals = computed(() => props.item.proposals ?? [])
const trialCount = computed(() => proposals.value.filter(proposal => proposal.status === 'trial').length)
</script>

<template>
  <div class="proposal-cell" data-testid="beat-proposals" :data-record-id="item.id" :data-trial-count="trialCount">
    <ul class="proposal-list" aria-label="拍位提议清单">
      <li
        v-for="proposal in proposals"
        :key="proposal.id"
        class="proposal-item"
        data-testid="beat-proposal"
        :data-proposal-id="proposal.id"
        :data-beat="proposal.beat"
        :data-status="proposal.status"
      >
        <span class="proposal-beat">{{ beatLabel(proposal.beat) }}</span>
        <StatusPill :tone="proposal.status === 'trial' ? 'warn' : proposal.status === 'superseded' ? 'neutral' : 'good'">
          {{ proposalStatusLabel(proposal.status) }}
        </StatusPill>
        <span v-if="proposal.author || proposal.source" class="proposal-origin">
          <template v-if="proposal.author">{{ proposal.author }}</template><template v-if="proposal.author && proposal.source"> · </template>{{ proposal.source }}
        </span>
        <span v-if="proposal.note" class="proposal-note">“{{ proposal.note }}”</span>
        <AppButton
          v-if="canFinalize && proposal.status === 'trial'"
          class="small-button finalize-beat"
          :data-testid="`finalize-beat-${proposal.beat}`"
          :aria-label="`将${beatLabel(proposal.beat)}定为谱面拍`"
          @click="emit('finalize', proposal.id)"
        >定为谱面拍</AppButton>
      </li>
    </ul>
    <p v-if="trialCount > 0" class="proposal-hint">
      {{ trialCount }} 份试唱提议只供排练对照，待指挥回来定谱；当前谱面定拍以绿色「定谱」标记为准。
    </p>
  </div>
</template>
