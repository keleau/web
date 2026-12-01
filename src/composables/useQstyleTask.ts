/**
 * Q 版化任务：上传完成后自动把首张参考图做成 Q 版形象。
 *
 * 两种来源，页面会明确区分：
 * - 已填「图片 Q 版化 Key」：调用 POST /custom/qstyle-tasks 并轮询，拿到真实结果图；
 * - 未填 Key：用本地 Q 版预览顶住交互，页面上标注「本地预览」，不会冒充 AI 结果。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  cancelQstyleTask,
  createQstyleTask,
  getQstyleTask,
  type QstyleTask,
} from '@/api/custom'
import { ApiError } from '@/api/error'
import { createLocalQstyle } from '@/utils/qstyleImage'
import { hasServiceKey } from '@/config/serviceKeys'

export type QstylePhase = 'idle' | 'queued' | 'processing' | 'succeeded' | 'failed' | 'local'

interface UseQstyleTaskOptions {
  /** 轮询间隔（毫秒） */
  interval?: number
  /** 最长等待时间，超时判定失败 */
  maxWait?: number
}

export interface QstyleSource {
  file: File
  referenceId: string
}

export function useQstyleTask(options: UseQstyleTaskOptions = {}) {
  const interval = options.interval ?? 1000
  const maxWait = options.maxWait ?? 3 * 60 * 1000

  const phase = ref<QstylePhase>('idle')
  const progress = ref(0)
  const imageUrl = ref('')
  const errorMessage = ref('')
  const taskId = ref('')

  const isLocal = computed(() => phase.value === 'local')
  const isBusy = computed(() => phase.value === 'queued' || phase.value === 'processing')
  const isReady = computed(() => phase.value === 'succeeded' || phase.value === 'local')

  let timer: number | undefined
  let requestToken = 0
  let startedAt = 0
  let disposed = false
  let lastSource: QstyleSource | null = null

  function clearTimer() {
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timer = undefined
    }
  }

  function resetState() {
    clearTimer()
    phase.value = 'idle'
    progress.value = 0
    imageUrl.value = ''
    errorMessage.value = ''
    taskId.value = ''
  }

  function fail(message: string) {
    phase.value = 'failed'
    progress.value = 0
    errorMessage.value = message
  }

  /** 本地预览：未配置 Key 或接口不可用时的兜底，页面会标注来源 */
  async function runLocal(token: number) {
    const source = lastSource
    if (!source) return

    phase.value = 'processing'
    progress.value = 24
    try {
      const url = await createLocalQstyle(source.file)
      if (disposed || token !== requestToken) return
      imageUrl.value = url
      progress.value = 100
      phase.value = 'local'
      errorMessage.value = ''
    } catch (error) {
      if (disposed || token !== requestToken) return
      fail(error instanceof Error ? error.message : '本地 Q 版预览生成失败')
    }
  }

  function apply(next: QstyleTask) {
    phase.value = next.status
    progress.value = Math.min(100, Math.max(0, Math.round(next.progress)))

    if (next.status === 'succeeded') {
      const url = next.imageUrl || ''
      if (!url) {
        fail('Q 版化任务已结束，但没有返回图片地址')
        return
      }
      imageUrl.value = url
      progress.value = 100
      return
    }

    if (next.status === 'failed') {
      fail(next.errorMessage || 'Q 版化失败，请重试')
    }
  }

  function schedule(token: number) {
    clearTimer()
    timer = window.setTimeout(() => void poll(token), interval)
  }

  async function poll(token: number) {
    if (!taskId.value) return

    if (Date.now() - startedAt > maxWait) {
      fail('Q 版化超时，请重试')
      return
    }

    try {
      const next = await getQstyleTask(taskId.value)
      if (disposed || token !== requestToken) return
      apply(next)
      if (next.status === 'queued' || next.status === 'processing') schedule(token)
    } catch (error) {
      if (disposed || token !== requestToken) return
      fail(error instanceof ApiError ? error.message : 'Q 版化服务暂时不可用，请稍后重试')
    }
  }

  /** 开始一次 Q 版化；已配 Key 走接口，未配 Key 走本地预览 */
  async function start(source: QstyleSource) {
    const previousTaskId = isBusy.value ? taskId.value : ''
    if (previousTaskId) void cancelQstyleTask(previousTaskId).catch(() => {})

    const token = ++requestToken
    clearTimer()
    lastSource = source
    resetState()
    startedAt = Date.now()

    if (!hasServiceKey('qstyle')) {
      await runLocal(token)
      return
    }

    phase.value = 'queued'
    progress.value = 4

    try {
      const created = await createQstyleTask({ referenceIds: [source.referenceId] })
      if (disposed || token !== requestToken) return
      taskId.value = created.taskId
      apply(created)
      if (created.status === 'queued' || created.status === 'processing') schedule(token)
    } catch (error) {
      if (disposed || token !== requestToken) return
      const reason = error instanceof ApiError ? error.message : '网络异常'
      fail(`Q 版化接口未就绪：${reason}。可先用本地预览，接入服务后会自动切换。`)
    }
  }

  /** 用户主动选择「用本地预览代替」，不算静默降级 */
  async function useLocalPreview() {
    const source = lastSource
    if (!source) return
    const token = ++requestToken
    clearTimer()
    const runningTask = taskId.value
    if (runningTask) void cancelQstyleTask(runningTask).catch(() => {})
    taskId.value = ''
    await runLocal(token)
  }

  /** 用上一次的图片重试 */
  async function retry() {
    if (lastSource) await start(lastSource)
  }

  function cancel() {
    requestToken += 1
    const runningTask = isBusy.value ? taskId.value : ''
    resetState()
    if (runningTask) void cancelQstyleTask(runningTask).catch(() => {})
  }

  onBeforeUnmount(() => {
    disposed = true
    requestToken += 1
    clearTimer()
    const runningTask = isBusy.value ? taskId.value : ''
    if (runningTask) void cancelQstyleTask(runningTask).catch(() => {})
  })

  return {
    phase,
    progress,
    imageUrl,
    errorMessage,
    isLocal,
    isBusy,
    isReady,
    start,
    retry,
    cancel,
    useLocalPreview,
    resetState,
  }
}
