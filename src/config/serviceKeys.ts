/**
 * AI 服务密钥 —— 在代码里预留位置，不放到页面上
 *
 * 两种填法，任选其一：
 * 1. 直接改下面的常量（适合本地临时联调，注意别提交到仓库）；
 * 2. 在 `.env.development` / `.env.production` 里配 `VITE_QSTYLE_API_KEY`、`VITE_MODEL_API_KEY`（推荐）。
 *
 * 留空时请求不带任何密钥头，由后端使用自己的服务端 Key 兜底。
 */

const QSTYLE_API_KEY = ''
const MODEL_API_KEY = ''

export type ServiceKeyName = 'qstyle' | 'model'

/** 请求头字段：两个服务互不覆盖 */
export const SERVICE_KEY_HEADER: Record<ServiceKeyName, string> = {
  qstyle: 'X-Qstyle-Key',
  model: 'X-Model-Key',
}

const KEYS: Record<ServiceKeyName, string> = {
  qstyle: (import.meta.env.VITE_QSTYLE_API_KEY as string | undefined)?.trim() || QSTYLE_API_KEY,
  model: (import.meta.env.VITE_MODEL_API_KEY as string | undefined)?.trim() || MODEL_API_KEY,
}

/** 取 Key：未配置返回空字符串 */
export function getServiceKey(name: ServiceKeyName): string {
  return KEYS[name]
}

/** 是否已经配好某个服务的 Key */
export function hasServiceKey(name: ServiceKeyName): boolean {
  return KEYS[name].length > 0
}

/** 生成请求头；未配置时返回空对象，方便直接展开进 axios config */
export function serviceKeyHeaders(name: ServiceKeyName): { headers?: Record<string, string> } {
  const key = KEYS[name]
  if (!key) return {}
  return { headers: { [SERVICE_KEY_HEADER[name]]: key } }
}
