import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'beat', label: '换气起点（从零开始）', type: 'number', min: 0, max: 32, step: 0.25, unit: '拍' },
  { key: 'duration', label: '换气耗时', type: 'number', min: 0, max: 5, step: 0.01, unit: '秒' },
]

export const seedRecords: Item[] = [
  { id: 's1', name: '周棠', group: '女高音', values: { beat: 2, duration: 0.75 }, note: '第一处长音中段。' },
  { id: 's2', name: '章怡', group: '女高音', values: { beat: 3, duration: 0.58 }, note: '等第一位换气结束再进入。' },
  { id: 'a1', name: '叶遥', group: '女低音', values: { beat: 4, duration: 0.72 }, note: '在弱拍提前吸气。' },
  { id: 'a2', name: '费桐', group: '女低音', values: { beat: 5, duration: 0.65 }, note: '与同声部前一人的起点相隔一拍。' },
  { id: 't1', name: '吴峻', group: '男高音', values: { beat: 6, duration: 0.68 }, note: '对照指挥左手提示。' },
  { id: 't2', name: '岑林', group: '男高音', values: { beat: 7, duration: 0.59 }, note: '在前一位发声回归后吸气。' },
  { id: 'b1', name: '邵宁', group: '男低音', values: { beat: 8, duration: 0.71 }, note: '关注和声换位时的支撑。' },
  { id: 'b2', name: '许冬', group: '男低音', values: { beat: 9, duration: 0.6 }, note: '第二行谱末前换气。' },
]
