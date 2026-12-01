/**
 * 自有模型文件的纯函数工具：格式表、大小、校验与展示文案。
 * 组件 / composable / 页面只从这里取常量，避免规则散落。
 */
import type { ModelFileKind } from '@/types/modelFile'

/** 单次最多上传文件数（与嘉立创一致） */
export const MAX_MODEL_FILES = 20
/** 单个文件大小上限（MB） */
export const MAX_MODEL_SIZE_MB = 100

/** 3D 工程文件格式 */
export const MODEL_FILE_FORMATS = ['stl', 'step', 'stp', 'obj', 'matpart', '3mf'] as const
/** 全彩打印压缩包 */
export const MODEL_ARCHIVE_FORMATS = ['zip', 'rar'] as const

/** 可解析出网格、能在线预览的格式（STEP / STP / MATPART 需转档） */
export const MODEL_PREVIEW_FORMATS = ['stl', 'obj', '3mf'] as const

/** 文件选择框 accept */
export const MODEL_FILE_ACCEPT = [
  ...MODEL_FILE_FORMATS.map((format) => `.${format}`),
  ...MODEL_ARCHIVE_FORMATS.map((format) => `.${format}`),
].join(',')

/** 空态 / 说明文案 */
export const MODEL_FILE_FORMAT_LABEL = MODEL_FILE_FORMATS.map((format) => format.toUpperCase()).join(
  ' / ',
)
export const MODEL_ARCHIVE_LABEL = MODEL_ARCHIVE_FORMATS.map((format) => format.toUpperCase()).join(
  ' / ',
)

/** 单个被拒绝的文件及原因，页面用列表展示，不只弹一条 toast */
export interface ModelFileReject<T> {
  file: T
  message: string
}

export function getFileExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() ?? ''
}

export function isModelFileFormat(format: string): boolean {
  return (MODEL_FILE_FORMATS as readonly string[]).includes(format)
}

export function isModelArchiveFormat(format: string): boolean {
  return (MODEL_ARCHIVE_FORMATS as readonly string[]).includes(format)
}

export function getModelFileKind(format: string): ModelFileKind {
  if (isModelArchiveFormat(format)) return 'archive'
  if (format === 'step' || format === 'stp' || format === 'matpart') return 'cad'
  if (isModelFileFormat(format)) return 'mesh'
  return 'unknown'
}

export function isModelFilePreviewable(format: string): boolean {
  return (MODEL_PREVIEW_FORMATS as readonly string[]).includes(format)
}

export function formatModelFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export interface CollectModelFilesResult {
  accepted: File[]
  rejected: ModelFileReject<File>[]
}

/**
 * 批量校验待上传文件：
 * 1. 扩展名白名单；2. 单文件 < 100MB；3. 不与已选列表重复；4. 不超过数量上限。
 * 返回可加入列表的文件与逐条拒绝原因，调用方负责提示。
 */
export function collectModelFiles(
  incoming: readonly File[],
  existing: readonly { name: string; size: number }[] = [],
  max = MAX_MODEL_FILES,
): CollectModelFilesResult {
  const accepted: File[] = []
  const rejected: ModelFileReject<File>[] = []
  const seen = new Set(existing.map((item) => `${item.name}:${item.size}`))
  const room = Math.max(0, max - existing.length)

  for (const file of incoming) {
    const format = getFileExtension(file.name)

    if (!isModelFileFormat(format) && !isModelArchiveFormat(format)) {
      rejected.push({
        file,
        message: `「${file.name}」格式不支持，仅支持 ${MODEL_FILE_FORMAT_LABEL} 与 ${MODEL_ARCHIVE_LABEL}`,
      })
      continue
    }

    if (file.size >= MAX_MODEL_SIZE_MB * 1024 * 1024) {
      rejected.push({
        file,
        message: `「${file.name}」超过 ${MAX_MODEL_SIZE_MB}MB，请压缩或拆分后再上传`,
      })
      continue
    }

    const key = `${file.name}:${file.size}`
    if (seen.has(key)) {
      rejected.push({ file, message: `「${file.name}」已经在列表里了` })
      continue
    }

    if (accepted.length >= room) {
      rejected.push({
        file,
        message: `单次最多上传 ${max} 个文件，「${file.name}」未加入`,
      })
      continue
    }

    seen.add(key)
    accepted.push(file)
  }

  return { accepted, rejected }
}

/** 预览不支持时的解释文案 */
export function previewUnavailableText(format: string): string {
  if (getModelFileKind(format) === 'archive') {
    return '压缩包不参与在线预览，工坊会在下单后解压核对模型与壁厚。'
  }
  return '该格式暂不支持在线预览，提交后由工坊人工核对结构与壁厚。'
}
