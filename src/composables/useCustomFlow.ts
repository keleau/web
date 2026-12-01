/**
 * 定制页的「参考图 → Q 版 → 3D」流程编排
 *
 * 页面只保留布局和文案，任务状态、自动触发、弹窗时机都收在这里：
 * - 首张参考图上传成功 → 自动 Q 版化
 * - Q 版出图 → 自动弹出 3D 生成确认框（同一张图只弹一次）
 * - 确认后才创建建模任务，避免白烧算力
 * - 移除参考图 → 同时取消 Q 版与建模任务
 */
import { computed, ref, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useModelingTask } from './useModelingTask'
import { useQstyleTask } from './useQstyleTask'
import type { ReferenceFile } from '@/types/upload'

interface UseCustomFlowOptions {
  /** 上传组件维护的参考图列表 */
  references: Ref<ReferenceFile[]>
  /** 已上传成功的文件 ID（下单与建模共用） */
  referenceIds: () => string[]
  /** 当前选中的商品，可为空 */
  productId: () => string | undefined
  onError?: (message: string) => void
}

export function useCustomFlow(options: UseCustomFlowOptions) {
  /* ---------------- Q 版化 ---------------- */

  const qstyle = useQstyleTask({ interval: 1000 })

  const {
    phase: qstylePhase,
    progress: qstyleProgress,
    imageUrl: qstyleImage,
    errorMessage: qstyleError,
    isLocal: qstyleLocal,
    isBusy: qstyleBusy,
    isReady: qstyleReady,
  } = qstyle

  /** 首张参考图既做 Q 版，也做 3D 主参考 */
  const primaryRef = computed<ReferenceFile | null>(() => options.references.value[0] ?? null)

  /** uid + referenceId 同时变化才重新触发，避免上传进度导致重复请求 */
  const primaryToken = computed(() => {
    const first = primaryRef.value
    return first && first.referenceId ? `${first.uid}:${first.referenceId}` : ''
  })

  /* ---------------- 3D 建模 ---------------- */

  const modeling = useModelingTask({
    interval: 1100,
    onError: options.onError,
  })

  const {
    phase: modelingPhase,
    progress: modelingProgress,
    isBusy: modelingBusy,
    modelUrl: modelingModelUrl,
    errorMessage: modelingErrorMessage,
    retry: retryModeling,
  } = modeling

  const modelDialogVisible = ref(false)
  const modelRequesting = ref(false)
  /** 已经为哪张图弹过 3D 生成弹窗，避免反复打断 */
  let promptedUid = ''
  /** 让 Q 版图先露一下再弹窗，避免上传后立刻糊一脸对话框 */
  let dialogTimer: ReturnType<typeof setTimeout> | null = null

  function clearDialogTimer() {
    if (dialogTimer) {
      clearTimeout(dialogTimer)
      dialogTimer = null
    }
  }

  function startQstyleForPrimary() {
    const first = primaryRef.value
    if (!first?.referenceId) {
      qstyle.cancel()
      modeling.cancel()
      promptedUid = ''
      clearDialogTimer()
      modelDialogVisible.value = false
      return
    }
    void qstyle.start({ file: first.file, referenceId: first.referenceId })
  }

  // 首张图上传成功 → 自动 Q 版化；图被移除 → 清空 Q 版与建模状态
  watch(primaryToken, () => startQstyleForPrimary(), { immediate: true })

  // Q 版形象出来后自动弹出「生成 3D 模型」，同一张图只弹一次
  watch(
    [() => qstylePhase.value, () => qstyleImage.value],
    () => {
      if (!qstyleReady.value) return
      const uid = primaryRef.value?.uid ?? ''
      if (!uid || uid === promptedUid) return
      promptedUid = uid
      clearDialogTimer()
      dialogTimer = setTimeout(() => {
        dialogTimer = null
        modelDialogVisible.value = true
      }, 700)
    },
  )

  /* ---------------- 对外操作 ---------------- */

  function regenerateQstyle() {
    const first = primaryRef.value
    if (!first) {
      ElMessage.warning('请先上传一张参考图')
      return
    }
    if (!first.referenceId) {
      ElMessage.warning('参考图还在上传，请稍候')
      return
    }
    void qstyle.start({ file: first.file, referenceId: first.referenceId })
  }

  function useLocalQstyle() {
    void qstyle.useLocalPreview()
  }

  function openModelDialog() {
    if (!qstyleReady.value) {
      ElMessage.warning('Q 版形象还没生成好')
      return
    }
    modelDialogVisible.value = true
  }

  /** 弹窗确认后才真正建 3D 模型 */
  async function confirmModelGenerate() {
    const first = primaryRef.value
    if (!first?.referenceId) {
      ElMessage.warning('参考图还未上传完成')
      return
    }

    modelRequesting.value = true
    try {
      modelDialogVisible.value = false
      await modeling.start({
        productId: options.productId(),
        referenceIds: options.referenceIds(),
        // 本地预览图不回传，避免把前端生成的图当成 AI 结果
        qstyleUrl: qstyleReady.value && !qstyleLocal.value ? qstyleImage.value : undefined,
        note: '按 Q 版形象生成 3D 手办',
      })
    } finally {
      modelRequesting.value = false
    }
  }

  /** 下单完成或离开页面时清空整条链路 */
  function resetFlow() {
    qstyle.cancel()
    modeling.cancel()
    promptedUid = ''
    clearDialogTimer()
    modelDialogVisible.value = false
  }

  return {
    qstylePhase,
    qstyleProgress,
    qstyleImage,
    qstyleError,
    qstyleLocal,
    qstyleBusy,
    qstyleReady,
    modelingPhase,
    modelingProgress,
    modelingBusy,
    modelingModelUrl,
    modelingErrorMessage,
    retryModeling,
    modelDialogVisible,
    modelRequesting,
    regenerateQstyle,
    useLocalQstyle,
    openModelDialog,
    confirmModelGenerate,
    resetFlow,
  }
}
