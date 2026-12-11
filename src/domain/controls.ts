import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'tempo', label: '节拍速度', type: 'number', min: 30, max: 220, step: 1, unit: 'BPM' },
  { key: 'length', label: '长句长度', type: 'number', min: 1, max: 32, step: 1, unit: '拍' },
  { key: 'minimum', label: '每声部最少发声人数', type: 'number', min: 1, max: 12, step: 1, unit: '人' },
]

export const scenarios: Scenario[] = [
  { name: '常速错开档', description: '长句保持每分钟 72 拍，每个声部至少一人发声。', values: { tempo: 72, length: 12, minimum: 1 } },
  { name: '加速合排档', description: '伴奏提高到每分钟 112 拍，团员保持原有换气时长。', values: { tempo: 112, length: 12, minimum: 1 } },
  { name: '双人保底档', description: '后四拍继续延长，指挥要求每个声部都有两人发声。', values: { tempo: 60, length: 16, minimum: 2 } },
]
