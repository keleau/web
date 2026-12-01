/** 模型文件上传域类型：上传组件、预览组件、页面、接口层共用 */

import type { UploadStatus } from './upload'

export type ModelFileKind = 'mesh' | 'cad' | 'archive' | 'unknown'

/**
 * 模型文件条目。
 * - fileId 是后端返回的文件 ID，下单时回传
 * - 预览直接用本地 File 解析，不依赖后端是否已回传地址
 */
export interface ModelFileItem {
  /** 前端唯一标识，避免同名文件 key 冲突 */
  uid: string
  file: File
  /** 小写扩展名，例如 stl / step */
  ext: string
  kind: ModelFileKind
  status: UploadStatus
  progress: number
  fileId?: string
  remoteUrl?: string
  errorMessage?: string
}

export type ModelFileUploader = (
  file: File,
  onProgress?: (percent: number) => void,
) => Promise<{ id: string; url: string }>
