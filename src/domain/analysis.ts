import type { Finding, Item, Parameters, Result } from '../core/types'

type Segment = { start: number; end: number; voices: number }
const read = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : NaN
const seconds = (ticks: number) => (ticks / 1e6).toFixed(3)

function sweep(events: Map<number, number>, total: number): Segment[] {
  const points = [...events.keys()].sort((a, b) => a - b)
  const segments: Segment[] = []
  let voices = total
  points.slice(0, -1).forEach((start, index) => {
    voices += events.get(start) ?? 0
    const end = points[index + 1]
    const previous = segments.at(-1)
    if (previous?.voices === voices) previous.end = end
    else segments.push({ start, end, voices })
  })
  return segments
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const tempo = read(parameters.tempo)
  const length = read(parameters.length)
  const minimum = read(parameters.minimum)
  const settingsValid = tempo >= 30 && tempo <= 220 && length >= 1 && length <= 32 &&
    Number.isInteger(minimum) && minimum >= 1 && minimum <= 12
  const findings: Finding[] = []
  const groups = new Map<string, Item[]>()
  for (const item of items) {
    const beat = read(item.values.beat)
    const duration = read(item.values.duration)
    const name = item.group.trim()
    if (!(beat >= 0 && beat <= 32 && duration >= 0 && duration <= 5 && name)) {
      findings.push({ id: item.id, title: item.name, detail: '复核换气拍位、时长和声部填写。', value: '换气数据无效', tone: 'neutral' })
    } else {
      const team = groups.get(name) ?? []
      team.push(item)
      groups.set(name, team)
    }
  }

  const duration = settingsValid ? Math.round(length * 60 / tempo * 1e6) : 0
  const parts = settingsValid ? [...groups].map(([group, team]) => {
    const events = new Map<number, number>([[0, 0], [duration, 0]])
    for (const item of team) {
      const beat = read(item.values.beat)
      const breathing = read(item.values.duration)
      const start = Math.round(beat * 60 / tempo * 1e6)
      const end = Math.min(duration, Math.round((beat * 60 / tempo + breathing) * 1e6))
      if (end <= start) continue
      events.set(start, (events.get(start) ?? 0) - 1)
      events.set(end, (events.get(end) ?? 0) + 1)
    }
    const segments = sweep(events, team.length)
    const lowest = Math.min(...segments.map(segment => segment.voices))
    return { group, segments, lowest }
  }) : []
  let gapCount = 0
  let gapDuration = 0
  for (const part of parts) {
    const gaps: Segment[] = []
    for (const segment of part.segments) {
      if (segment.voices >= minimum) continue
      const previous = gaps.at(-1)
      if (previous?.end === segment.start) {
        previous.end = segment.end
        previous.voices = Math.min(previous.voices, segment.voices)
      } else gaps.push({ ...segment })
    }
    if (!gaps.length) {
      findings.push({ id: `part-${part.group}`, title: part.group, detail: '全长句均满足设定人数。', value: `最少 ${part.lowest} 人`, tone: 'good' })
    }
    gaps.forEach((gap, index) => {
      gapCount++
      gapDuration += gap.end - gap.start
      findings.push({
        id: `gap-${part.group}-${index}`, title: `${part.group} · 第 ${index + 1} 段`,
        detail: `${seconds(gap.start)}–${seconds(gap.end)} 秒内最低 ${gap.voices} 人，比要求少 ${minimum - gap.voices} 人。`,
        value: `覆盖减少 ${seconds(gap.end - gap.start)} 秒`, tone: 'warn',
      })
    })
  }

  return {
    headline: !settingsValid ? '长句设定需补全' : gapCount ? '出现声部覆盖缺口' : findings.some(finding => finding.tone === 'neutral') ? '部分换气记录待核对' : parts.length ? '声部发声覆盖连续' : '暂无声部记录',
    summary: `校对 ${parts.length} 个声部，合计 ${gapCount} 段低于设定发声人数。`,
    metrics: [
      { label: '最低发声人数', value: parts.length ? `${Math.min(...parts.map(part => part.lowest))} 人` : '待复核', detail: '所有声部在乐句内的最低值' },
      { label: '覆盖不足窗口', value: `${gapCount} 段`, detail: '同一声部相邻缺口合并' },
      { label: '累计缺口时长', value: `${seconds(gapDuration)} 秒`, detail: '各声部缺口时长相加' },
    ],
    findings,
    plot: {
      title: '各声部最低发声人数', unit: '人', variant: 'bars',
      marks: parts.map(part => ({ label: part.group, value: part.lowest, limit: minimum })),
    },
  }
}
