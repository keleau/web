/**
 * AI 服务 Key 配置（前端占位，后续接入真实服务时直接填写）
 *
 * - 目前只保存在 localStorage，随请求头带给后端；后端也可以忽略它、使用自己的服务端 Key
 * - 页面在两处都会露出输入位置：图片 Q 版化、3D 模型生成
 */
import { reactive } from 'vue'
import { readStorage, writeStorage, STORAGE_KEYS } from './storage'

export type ServiceKeyName = 'qstyle' | 'model'

export interface ServiceKeys {
  /** 图片 Q 版化服务 Key */
  qstyle: string
  /** 3D 模型生成服务 Key */
  model: string
}

export const SERVICE_KEY_LABEL: Record<ServiceKeyName, string> = {
  qstyle: '图片 Q 版化 Key',
  model: '3D 模型生成 Key',
}

/** 请求头字段名：两个服务互不覆盖 */
export const SERVICE_KEY_HEADER: Record<ServiceKeyName, string> = {
  qstyle: 'X-Qstyle-Key',
  model: 'X-Model-Key',
}

const EMPTY: ServiceKeys = { qstyle: '', model: '' }

/** 模块级单例：任意组件读写都是同一份状态 */
const state = reactive<ServiceKeys>({ ...EMPTY, ...readStorage<Partial<ServiceKeys>>(STORAGE_KEYS.serviceKeys, {}) })

export function useServiceKeys() {
  function setKey(name: ServiceKeyName, value: string) {
    state[name] = value.trim()
    writeStorage(STORAGE_KEYS.serviceKeys, { ...state })
  }

  function clearKey(name: ServiceKeyName) {
    setKey(name, '')
  }

  return { keys: state, setKey, clearKey }
}

/** 供 api 层构造请求头 */
export function getServiceKey(name: ServiceKeyName): string {
  return state[name]
}

/** 只展示尾部 4 位，避免明文铺在页面上 */
export function maskKey(value: string): string {
  if (!value) return ''
  if (value.length <= 8) return '••••••'
  return `••••••${value.slice(-4)}`
}
