export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role }

/**
 * 拍位提议生命周期：
 * - score：谱面原本标注的定谱拍（如周棠的第 2 拍）
 * - trial：排练中登记的试唱提议（领唱第 3 拍、伴奏第 4 拍），只供指挥选择
 * - finalized：指挥回来后选定的定谱拍
 * - superseded：被新定谱拍替换的旧谱面拍
 */
export type BeatProposalStatus = 'score' | 'trial' | 'finalized' | 'superseded'
export type BeatProposal = {
  id: string
  beat: number
  at: string
  clientId: string
  status: BeatProposalStatus
  /** 登记人，如「领唱」「伴奏」「指挥」 */
  author?: string
  /** 登记依据，如「声部试唱」「钢琴过门」 */
  source?: string
  /** 该提议附带的说明 */
  note?: string
}

export type Item = {
  id: string
  name: string
  group: string
  /** 权威字段：beat 始终表示当前谱面定谱拍；排练新拍位进入 proposals */
  values: Record<string, InputValue>
  note: string
  /** 同一团员的全部拍位提议（含原始谱面拍），并发登记只追加、不覆盖 */
  proposals?: BeatProposal[]
  rev?: number
  updatedAt?: string
  updatedBy?: string
}

/** 编辑器提交时携带的增量意图：只有 touched 中的字段会合并进最新记录 */
export type RecordEditIntent = {
  /** 本次实际改动过的表单键：name / group / note / 字段 key（如 beat） */
  touched?: string[]
  /** proposal=只登记试唱提议（默认）；score=直接订正谱面定拍 */
  beatMode?: 'proposal' | 'score'
  proposalAuthor?: string
  proposalSource?: string
  proposalNote?: string
  actor?: string
}

/** 一次保存后可直接展示给伴奏/登记人的临时提示信息 */
export type SaveCue = {
  itemId: string
  itemName: string
  beat: number
  status: BeatProposalStatus
  author?: string
  source?: string
}

export type SaveResult = { ok: true; message: string; cue?: SaveCue } | { ok: false; error: string }
