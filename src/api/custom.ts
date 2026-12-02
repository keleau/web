/**
 * 定制服务接口：参考图上传 → 建模任务 → 提交定制订单。
 *
 * 默认走 mock（VITE_USE_MOCK 未设为 'false' 时开启），便于无后端联调。
 * 接口路径与 docs/backend/01-后端接口与功能文档.md 保持一致。
 */
import { http } from './request'
import { ApiError } from './error'
import { API_ERROR_CODES } from '@/types/api'
import { serviceKeyHeaders } from '@/config/serviceKeys'

export const isMockMode = import.meta.env.VITE_USE_MOCK !== 'false'

export type UploadProgress = (percent: number) => void

export interface UploadedReference {
  id: string
  url: string
}

export interface CustomOrderPayload {
  productId?: string
  note?: string
  /** 成品尺寸，例如 "7cm" / "18cm"（自定义尺寸由前端拼好单位） */
  size?: string
  /** 备注附件的文件 ID（图片，最多 3 个） */
  attachmentIds?: string[]
  /** 已上传参考图的文件 ID（不是本地 File） */
  referenceIds: string[]
  /** 已上传模型文件的文件 ID（上传模型模式使用） */
  modelFileIds?: string[]
  /** 定制入口：照片生成 / 自有模型 */
  uploadMode?: 'photo' | 'model'
  customer: {
    name: string
    phone: string
    address: string
  }
}

export interface CustomOrderResult {
  orderId: string
  orderNo: string
  status: 'pending' | 'confirmed' | 'producing' | 'shipped' | 'completed' | 'cancelled'
}

export type ModelingStatus = 'queued' | 'processing' | 'succeeded' | 'failed'

export interface ModelingTask {
  taskId: string
  status: ModelingStatus
  /** 0–100 */
  progress: number
  /** 成功后的 .glb 地址；mock 模式不返回，前端退回本地浮雕预览 */
  modelUrl?: string
  previewUrl?: string
  errorMessage?: string
}

export interface CreateModelingTaskPayload {
  productId?: string
  referenceIds: string[]
  note?: string
  /** 是否以 Q 版形象建模：传入 Q 版图地址，后端可直接用 Q 版图做手办化建模 */
  qstyleUrl?: string
}

/* ---------------- mock 工具 ---------------- */

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

let mockReferenceSeq = 0

interface MockTaskRecord {
  createdAt: number
  duration: number
}

const mockTasks = new Map<string, MockTaskRecord>()

/* ---------------- 参考图上传 ---------------- */

/** 上传单张参考图，返回文件 ID 与可访问地址 */
export async function uploadReferenceImage(
  file: File,
  onProgress?: UploadProgress,
): Promise<UploadedReference> {
  if (isMockMode) {
    onProgress?.(5)
    await wait(260)
    onProgress?.(48)
    await wait(280)
    onProgress?.(86)
    await wait(160)
    onProgress?.(100)
    mockReferenceSeq += 1
    return { id: `mock-ref-${Date.now()}-${mockReferenceSeq}`, url: '' }
  }

  const form = new FormData()
  form.append('file', file)
  return http.upload<UploadedReference>('/uploads/references', form, onProgress)
}

/* ---------------- 模型文件上传 ---------------- */

export interface UploadedModelFile {
  id: string
  url: string
}

let mockModelSeq = 0

/**
 * 上传单个模型文件（自有模型定制）。
 * 支持 STL / STEP / STP / OBJ / 3MF / MATPART，全彩可传 ZIP / RAR。
 * 前端已做格式、大小、数量校验，后端仍需再校验。
 */
export async function uploadModelFile(
  file: File,
  onProgress?: UploadProgress,
): Promise<UploadedModelFile> {
  if (isMockMode) {
    const steps = [8, 34, 62, 88, 100]
    for (const percent of steps) {
      await wait(90 + Math.round(Math.random() * 80))
      onProgress?.(percent)
    }
    mockModelSeq += 1
    return { id: `mock-model-${Date.now()}-${mockModelSeq}`, url: '' }
  }

  const form = new FormData()
  form.append('file', file)
  form.append('scene', 'custom')
  return http.upload<UploadedModelFile>('/uploads/models', form, onProgress)
}

/* ---------------- 图片 Q 版化任务 ---------------- */

export type QstyleStatus = 'queued' | 'processing' | 'succeeded' | 'failed'

export interface QstyleTask {
  taskId: string
  status: QstyleStatus
  /** 0–100 */
  progress: number
  /** Q 版化结果图地址 */
  imageUrl?: string | null
  errorMessage?: string | null
}

export interface CreateQstyleTaskPayload {
  /** 已上传的原图文件 ID */
  referenceIds: string[]
  /** 目标风格，默认 chibi（Q 版手办） */
  style?: 'chibi'
  /** 额外要求，例如「保留耳朵和项圈」 */
  prompt?: string
}

/**
 * 创建 Q 版化任务（上传成功后自动调用）。
 * 未接后端时直接抛错，由页面显式提示，不做静默降级。
 */
export async function createQstyleTask(payload: CreateQstyleTaskPayload): Promise<QstyleTask> {
  if (!payload.referenceIds.length) {
    throw new ApiError('请先上传至少一张参考图', API_ERROR_CODES.BAD_REQUEST)
  }
  return http.post<QstyleTask>('/custom/qstyle-tasks', payload, {
    ...serviceKeyHeaders('qstyle'),
    // 错误由页面卡片展示，避免再弹一条相同的 toast
    skipErrorMessage: true,
  })
}

/** 查询 Q 版化任务（建议 1s 轮询一次） */
export async function getQstyleTask(taskId: string): Promise<QstyleTask> {
  return http.get<QstyleTask>(`/custom/qstyle-tasks/${encodeURIComponent(taskId)}`, {
    skipErrorMessage: true,
  })
}

/** 取消 Q 版化任务，失败不影响前端状态 */
export async function cancelQstyleTask(taskId: string): Promise<void> {
  await http.delete<void>(`/custom/qstyle-tasks/${encodeURIComponent(taskId)}`, {
    skipErrorMessage: true,
  })
}

/* ---------------- 建模任务 ---------------- */

/** 创建建模任务：上传完成后调用，返回 taskId 供轮询 */
export async function createModelingTask(
  payload: CreateModelingTaskPayload,
): Promise<ModelingTask> {
  if (!payload.referenceIds.length) {
    throw new ApiError('请先上传至少一张参考图', API_ERROR_CODES.BAD_REQUEST)
  }

  if (isMockMode) {
    await wait(220)
    const taskId = `mock-task-${Date.now()}`
    mockTasks.set(taskId, {
      createdAt: Date.now(),
      // 2.4–3.6s，和后端真实建模耗时保持同一量级，便于调交互
      duration: 2400 + Math.round(Math.random() * 1200),
    })
    return { taskId, status: 'queued', progress: 0 }
  }

  return http.post<ModelingTask>('/custom/model-tasks', payload, serviceKeyHeaders('model'))
}

/** 查询建模任务状态（建议 1–2s 轮询一次） */
export async function getModelingTask(taskId: string): Promise<ModelingTask> {
  if (isMockMode) {
    const record = mockTasks.get(taskId)
    if (!record) {
      return {
        taskId,
        status: 'failed',
        progress: 0,
        errorMessage: '建模任务不存在或已过期',
      }
    }

    const elapsed = Date.now() - record.createdAt
    const progress = Math.min(96, Math.round((elapsed / record.duration) * 96))

    if (elapsed < 700) {
      return { taskId, status: 'queued', progress: Math.max(0, progress) }
    }
    if (elapsed < record.duration) {
      return { taskId, status: 'processing', progress }
    }
    // mock 不产出真实模型，前端自动退回「本地浮雕预览」
    mockTasks.delete(taskId)
    return { taskId, status: 'succeeded', progress: 100 }
  }

  return http.get<ModelingTask>(`/custom/model-tasks/${encodeURIComponent(taskId)}`)
}

/** 取消建模任务（后端可释放算力；失败不影响前端取消） */
export async function cancelModelingTask(taskId: string): Promise<void> {
  if (isMockMode) {
    mockTasks.delete(taskId)
    return
  }
  await http.delete<void>(`/custom/model-tasks/${encodeURIComponent(taskId)}`, {
    skipErrorMessage: true,
  })
}

/* ---------------- 定制订单 ---------------- */

/** 提交定制需求（参考图上传完成后调用） */
export async function submitCustomOrder(
  payload: CustomOrderPayload,
): Promise<CustomOrderResult> {
  if (isMockMode) {
    await wait(700)
    const stamp = Date.now()
    return {
      orderId: `MOCK-${stamp}`,
      orderNo: `CW${String(stamp).slice(-8)}`,
      status: 'pending',
    }
  }

  return http.post<CustomOrderResult>('/custom/orders', payload)
}
