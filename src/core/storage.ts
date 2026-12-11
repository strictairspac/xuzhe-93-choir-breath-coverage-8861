import { meta } from './workspace'
import { migrateState } from './records'
import type { State } from './types'

/**
 * 两个登记页（同一浏览器站点的两个标签页/窗口）共享同一个 localStorage 键。
 * 所有并发安全的读-改-写都以该键中的最新内容为基准。
 */
export const WORKSPACE_KEY = meta.slug + ':workspace:v1'
const CLIENT_KEY = meta.slug + ':client:v1'
const ACTOR_KEY = meta.slug + ':actor:v1'

export function readState(): State | undefined {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY)
    if (!raw) return undefined
    const data = JSON.parse(raw) as Partial<State> | null
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return undefined
    const role = ['operator', 'reviewer', 'reader'].includes(data.role as string) ? (data.role as State['role']) : 'operator'
    // 迁移旧版整包状态：为每条记录补齐拍位提议史（原始谱面拍作为 score 提议）。
    return migrateState({ items: data.items as State['items'], runs: data.runs, handoffs: data.handoffs, role })
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    // setItem 对同一事件循环内的同步调用是原子生效的；保存路径先读最新再合并，
    // 两个页面的保存处理器不会在“读-改-写”中间被对方插入。
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

/** 每个登记页一个稳定 clientId（sessionStorage 按标签页隔离），用于提议署名与去重。 */
export function getClientId(): string {
  try {
    let id = sessionStorage.getItem(CLIENT_KEY)
    if (!id) {
      id = crypto.randomUUID()
      sessionStorage.setItem(CLIENT_KEY, id)
    }
    return id
  } catch {
    return 'client-' + Math.random().toString(36).slice(2, 10)
  }
}

/** 登记页身份（领唱/伴奏/指挥），由页面工具栏选择，按标签页记住。 */
export function getActor(): string {
  try {
    const fromUrl = new URLSearchParams(location.search).get('actor') ?? new URLSearchParams(location.search).get('who')
    if (fromUrl) {
      sessionStorage.setItem(ACTOR_KEY, fromUrl)
      return fromUrl
    }
    return sessionStorage.getItem(ACTOR_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setActor(actor: string) {
  try {
    if (actor) sessionStorage.setItem(ACTOR_KEY, actor)
    else sessionStorage.removeItem(ACTOR_KEY)
  } catch {
    /* 隐私模式等场景下忽略，署名退化为空 */
  }
}
