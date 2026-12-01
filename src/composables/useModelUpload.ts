/**
 * 模型文件上传编排（自有模型定制）
 *
 * 与 ReferenceUploader 的分工保持一致：
 * - 组件只负责展示与拖拽，状态、校验、上传进度都收在这里
 * - 校验规则来自 @/utils/modelFile（纯函数，可单测）
 * - 上传函数由页面注入，组件不感知后端
 */
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  collectModelFiles,
  formatModelFileSize,
  getFileExtension,
  getModelFileKind,
  isModelFilePreviewable,
  MAX_MODEL_FILES,
  type ModelFileReject,
} from '@/utils/modelFile'
import type { ModelFileItem, ModelFileUploader } from '@/types/modelFile'

export interface UploadReject {
  uid: string
  name: string
  message: string
}

interface UseModelUploadOptions {
  uploader?: ModelFileUploader
  /** 单次文件数上限，默认 20 */
  max?: number
}

function createUid() {
  return `model-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function useModelUpload(options: UseModelUploadOptions = {}) {
  const max = options.max ?? MAX_MODEL_FILES
  const files = ref<ModelFileItem[]>([])
  const rejects = ref<UploadReject[]>([])

  const count = computed(() => files.value.length)
  const totalBytes = computed(() => files.value.reduce((sum, item) => sum + item.file.size, 0))
  const totalSizeText = computed(() => formatModelFileSize(totalBytes.value))
  const uploadingCount = computed(
    () => files.value.filter((item) => item.status === 'uploading').length,
  )
  const failedCount = computed(() => files.value.filter((item) => item.status === 'error').length)
  const doneCount = computed(() => files.value.filter((item) => item.status === 'done').length)

  /** 下单用的后端文件 ID */
  const readyIds = computed(() =>
    files.value.filter((item) => item.status === 'done' && item.fileId).map((item) => item.fileId!),
  )

  /** 第一个能本地预览的网格文件（STL / OBJ / 3MF） */
  const previewFile = computed<ModelFileItem | null>(
    () => files.value.find((item) => isModelFilePreviewable(item.ext)) ?? null,
  )

  const canSubmit = computed(
    () =>
      files.value.length > 0 &&
      uploadingCount.value === 0 &&
      failedCount.value === 0 &&
      readyIds.value.length === files.value.length,
  )

  function hasItem(item: ModelFileItem) {
    return files.value.some((current) => current.uid === item.uid)
  }

  function pushRejects(list: ModelFileReject<File>[]) {
    if (!list.length) return
    const mapped = list.map((entry) => ({
      uid: `${entry.file.name}-${entry.file.size}-${Math.random().toString(36).slice(2, 6)}`,
      name: entry.file.name,
      message: entry.message,
    }))
    rejects.value = [...mapped, ...rejects.value].slice(0, 6)
    ElMessage.warning(list[0].message)
  }

  /** 追加文件：校验 → 建条目 → 逐个小文件上传 */
  function addFiles(input: FileList | File[]) {
    const incoming = Array.from(input)
    if (!incoming.length) return

    const existing = files.value.map((item) => ({ name: item.file.name, size: item.file.size }))
    const { accepted, rejected } = collectModelFiles(incoming, existing, max)

    for (const file of accepted) {
      const ext = getFileExtension(file.name)
      const item = reactive<ModelFileItem>({
        uid: createUid(),
        file,
        ext,
        kind: getModelFileKind(ext),
        status: 'local',
        progress: 0,
      })
      files.value.push(item)
      void uploadItem(item)
    }

    pushRejects(rejected)
  }

  async function uploadItem(item: ModelFileItem) {
    const uploader = options.uploader
    if (!uploader || item.status === 'uploading') return

    item.status = 'uploading'
    item.progress = 0
    item.errorMessage = ''

    try {
      const result = await uploader(item.file, (percent) => {
        if (!hasItem(item)) return
        item.progress = Math.min(100, Math.max(0, Math.round(percent)))
      })

      // 上传期间被移除：丢弃结果，避免状态写回已删除条目
      if (!hasItem(item)) return

      item.fileId = result.id
      item.remoteUrl = result.url
      item.status = 'done'
      item.progress = 100
    } catch (error) {
      if (!hasItem(item)) return
      item.status = 'error'
      item.progress = 0
      item.errorMessage = error instanceof Error ? error.message : '上传失败'
      ElMessage.error(`「${item.file.name}」上传失败，可点击重试`)
    }
  }

  function removeItem(item: ModelFileItem) {
    // 上传中移除也先移出列表，回调会因 uid 不在列表而丢弃结果
    files.value = files.value.filter((current) => current.uid !== item.uid)
  }

  function retryItem(item: ModelFileItem) {
    void uploadItem(item)
  }

  function retryFailed() {
    files.value.filter((item) => item.status === 'error').forEach((item) => void uploadItem(item))
  }

  function dismissRejects() {
    rejects.value = []
  }

  function clearAll() {
    files.value = []
    rejects.value = []
  }

  /** 供页面在订单完成 / 切换模式时重置 */
  function reset() {
    clearAll()
  }

  return {
    files,
    rejects,
    max,
    count,
    totalBytes,
    totalSizeText,
    uploadingCount,
    failedCount,
    doneCount,
    readyIds,
    previewFile,
    canSubmit,
    addFiles,
    removeItem,
    retryItem,
    retryFailed,
    dismissRejects,
    clearAll,
    reset,
  }
}
