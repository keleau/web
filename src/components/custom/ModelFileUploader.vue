<script setup lang="ts">
/**
 * 模型文件上传组件（展示层）
 *
 * - 支持点击 / 拖拽追加文件
 * - 校验、上传、重试全部由父级 useModelUpload 处理，本组件只发事件
 * - 格式规则与嘉立创一致：3D 文件 + 全彩压缩包，≤20 个，单个 <100MB
 */
import { computed, ref } from 'vue'
import { Close, RefreshRight, Warning } from '@element-plus/icons-vue'
import {
  formatModelFileSize,
  MODEL_ARCHIVE_LABEL,
  MODEL_FILE_ACCEPT,
  MODEL_FILE_FORMAT_LABEL,
} from '@/utils/modelFile'
import type { UploadReject } from '@/composables/useModelUpload'
import type { ModelFileItem } from '@/types/modelFile'

const props = withDefaults(
  defineProps<{
    files: ModelFileItem[]
    rejects?: UploadReject[]
    max?: number
    /** mock 模式下显式标注，避免把模拟上传当成真实上传 */
    demo?: boolean
  }>(),
  { rejects: () => [], max: 20, demo: false },
)

const emit = defineEmits<{
  (e: 'add', files: FileList | File[]): void
  (e: 'remove', item: ModelFileItem): void
  (e: 'retry', item: ModelFileItem): void
  (e: 'clear'): void
  (e: 'dismiss-rejects'): void
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const dragDepth = ref(0)

const isFull = computed(() => props.files.length >= props.max)

function openPicker() {
  inputRef.value?.click()
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files?.length) emit('add', target.files)
  // 重置 value，保证再次选择同一个文件也能触发 change
  target.value = ''
}

function onDragEnter() {
  dragDepth.value += 1
  isDragging.value = true
}

function onDragLeave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
  isDragging.value = dragDepth.value > 0
}

function onDrop(event: DragEvent) {
  dragDepth.value = 0
  isDragging.value = false
  if (event.dataTransfer?.files.length) emit('add', event.dataTransfer.files)
}

function statusText(item: ModelFileItem) {
  if (item.status === 'uploading') return `${item.progress}%`
  if (item.status === 'done') return '已上传'
  if (item.status === 'error') return '上传失败'
  return '待上传'
}

function kindLabel(item: ModelFileItem) {
  if (item.kind === 'mesh') return '网格模型 · 可直接预览'
  if (item.kind === 'cad') return 'CAD 源文件 · 转档后生产'
  if (item.kind === 'archive') return '压缩包 · 全彩打印'
  return '文件'
}

function kindBadge(item: ModelFileItem) {
  return item.kind === 'mesh' ? 'mesh' : item.kind === 'cad' ? 'cad' : 'other'
}
</script>

<template>
  <div class="model-uploader">
    <input
      ref="inputRef"
      class="model-uploader__input"
      type="file"
      :accept="MODEL_FILE_ACCEPT"
      multiple
      @change="onInputChange"
    />

    <div
      class="model-uploader__zone"
      :class="{ 'is-dragging': isDragging, 'is-filled': files.length > 0 }"
      @dragenter.prevent="onDragEnter"
      @dragover.prevent
      @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop"
    >
      <button
        v-if="!files.length"
        class="model-uploader__empty"
        type="button"
        :aria-label="`上传模型文件，最多 ${max} 个`"
        @click="openPicker"
      >
        <span class="model-formats" aria-hidden="true">
          <i class="model-formats__file is-stl">STL</i>
          <i class="model-formats__file is-step">STEP</i>
          <i class="model-formats__file is-3mf">3MF</i>
          <i class="model-formats__plus">＋</i>
        </span>
        <span class="model-uploader__title">点击上传，或拖拽模型文件到这里</span>
        <span class="model-uploader__hint">
          {{ MODEL_FILE_FORMAT_LABEL }} · 全彩可传 {{ MODEL_ARCHIVE_LABEL }}
        </span>
        <span class="model-uploader__hint">单次 ≤ {{ max }} 个 · 单个 &lt; 100MB</span>
      </button>

      <template v-else>
        <div class="model-uploader__bar">
          <span>已选 {{ files.length }} / {{ max }} 个</span>
          <span>{{ formatModelFileSize(files.reduce((sum, item) => sum + item.file.size, 0)) }}</span>
        </div>

        <ul class="model-list">
          <li v-for="item in files" :key="item.uid" class="model-row">
            <span class="model-row__badge" :class="`is-${kindBadge(item)}`">
              {{ item.ext.toUpperCase() }}
            </span>
            <div class="model-row__copy">
              <p class="model-row__name" :title="item.file.name">{{ item.file.name }}</p>
              <span class="model-row__meta">
                {{ formatModelFileSize(item.file.size) }} · {{ kindLabel(item) }}
              </span>
              <span v-if="item.status === 'uploading'" class="model-row__progress">
                <i :style="{ width: `${item.progress}%` }"></i>
              </span>
            </div>
            <span class="model-row__status" :class="`is-${item.status}`">{{ statusText(item) }}</span>
            <button
              v-if="item.status === 'error'"
              class="model-row__action"
              type="button"
              :aria-label="`重试上传 ${item.file.name}`"
              @click="emit('retry', item)"
            >
              <el-icon :size="11"><RefreshRight /></el-icon>
            </button>
            <button
              class="model-row__action is-remove"
              type="button"
              :aria-label="`移除 ${item.file.name}`"
              @click="emit('remove', item)"
            >
              <el-icon :size="11"><Close /></el-icon>
            </button>
          </li>

          <li class="model-row model-row--add">
            <button class="model-row__add" type="button" :disabled="isFull" @click="openPicker">
              <span aria-hidden="true">＋</span>
              <small>{{ isFull ? `已达 ${max} 个上限` : '继续添加模型文件' }}</small>
            </button>
          </li>
        </ul>

        <div class="model-uploader__foot">
          <span>全彩打印可上传 {{ MODEL_ARCHIVE_LABEL }} 压缩包</span>
          <button type="button" @click="emit('clear')">清空</button>
        </div>
      </template>
    </div>

    <p v-if="demo" class="model-uploader__demo">
      演示模式：文件仅在前端模拟上传，不会真正发送到后端
    </p>

    <div v-if="rejects.length" class="model-uploader__rejects" role="alert">
      <el-icon :size="13"><Warning /></el-icon>
      <ul>
        <li v-for="reject in rejects" :key="reject.uid">{{ reject.message }}</li>
      </ul>
      <button type="button" aria-label="关闭提示" @click="emit('dismiss-rejects')">
        <el-icon :size="11"><Close /></el-icon>
      </button>
    </div>
  </div>
</template>

<style scoped>
.model-uploader {
  display: flex;
  width: 100%;
  flex: 1;
  flex-direction: column;
}

.model-uploader__input {
  display: none;
}

.model-uploader__zone {
  position: relative;
  display: flex;
  min-height: 188px;
  flex: 1;
  flex-direction: column;
  padding: 12px;
  border: 1px dashed var(--hairline-strong);
  background:
    radial-gradient(60% 90% at 50% 0%, rgba(2, 155, 254, 0.05), transparent 72%),
    rgba(255, 255, 255, 0.015);
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease;
}

.model-uploader__zone.is-dragging {
  border-color: var(--brand);
  background-color: var(--brand-soft);
}

.model-uploader__empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 16px 10px;
  text-align: center;
}

.model-uploader__empty:focus-visible {
  outline: 1px solid var(--brand);
  outline-offset: 4px;
}

.model-formats {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
  transform: rotate(-4deg);
}

.model-formats__file {
  position: relative;
  display: inline-flex;
  width: 34px;
  height: 37px;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: linear-gradient(150deg, #3b3b42, #26262c);
  color: rgba(255, 255, 255, 0.7);
  font-size: 8px;
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0.02em;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.28);
}

.model-formats__file::after {
  position: absolute;
  top: 0;
  right: 0;
  border-width: 0 9px 9px 0;
  border-style: solid;
  border-color: transparent rgba(255, 255, 255, 0.16) transparent transparent;
  content: '';
}

.model-formats__file.is-stl {
  transform: rotate(-8deg) translateY(2px);
}

.model-formats__file.is-step {
  transform: translateY(-3px);
}

.model-formats__file.is-3mf {
  transform: rotate(8deg) translateY(2px);
}

.model-formats__plus {
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
  border: 1px solid var(--hairline-strong);
  border-radius: 50%;
  color: var(--text-muted);
  font-size: 11px;
  font-style: normal;
}

.model-uploader__title {
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
}

.model-uploader__empty:hover .model-uploader__title {
  color: var(--text-primary);
}

.model-uploader__hint {
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.6;
}

.model-uploader__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 8px;
  color: var(--text-dim);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.model-list {
  display: flex;
  max-height: 322px;
  flex-direction: column;
  gap: 6px;
  overflow: auto;
  padding-right: 2px;
  list-style: none;
}

.model-row {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 8px 9px;
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.02);
}

.model-row__badge {
  display: inline-flex;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--hairline);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.model-row__badge.is-mesh {
  border-color: rgba(2, 155, 254, 0.32);
  background: rgba(2, 155, 254, 0.1);
  color: var(--brand-strong);
}

.model-row__badge.is-cad {
  border-color: var(--sand-border);
  background: var(--sand-soft);
  color: var(--sand);
}

.model-row__copy {
  min-width: 0;
  flex: 1;
}

.model-row__name {
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-row__meta {
  display: block;
  overflow: hidden;
  color: var(--text-dim);
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-row__progress {
  display: block;
  height: 2px;
  margin-top: 4px;
  background: rgba(255, 255, 255, 0.12);
}

.model-row__progress i {
  display: block;
  height: 100%;
  background: var(--brand);
  transition: width 0.25s ease;
}

.model-row__status {
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}

.model-row__status.is-done {
  color: var(--brand-strong);
}

.model-row__status.is-error {
  color: #ff8a8a;
}

.model-row__action {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--text-muted);
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.model-row__action:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
}

.model-row__action.is-remove:hover {
  background: rgba(220, 60, 60, 0.85);
  color: #fff;
}

.model-row--add {
  border-style: dashed;
  background: transparent;
}

.model-row__add {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 4px 0;
  color: var(--text-dim);
  font-size: 11px;
  transition: color 0.2s ease;
}

.model-row__add:hover:not(:disabled) {
  color: var(--brand-strong);
}

.model-row__add:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.model-row__add small {
  font-size: 10px;
}

.model-uploader__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: auto;
  padding-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
}

.model-uploader__foot button {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 10px;
  transition: color 0.2s ease;
}

.model-uploader__foot button:hover {
  color: var(--text-primary);
}

.model-uploader__demo {
  margin-top: 8px;
  color: var(--sand);
  font-size: 9.5px;
  line-height: 1.6;
}

.model-uploader__rejects {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 8px;
  padding: 8px 9px;
  border: 1px solid rgba(255, 150, 110, 0.32);
  background: rgba(255, 150, 110, 0.07);
  color: #ffb494;
  font-size: 10px;
  line-height: 1.6;
}

.model-uploader__rejects ul {
  flex: 1;
  padding-left: 12px;
  list-style: disc;
}

.model-uploader__rejects > .el-icon {
  margin-top: 3px;
  flex-shrink: 0;
}

.model-uploader__rejects > button {
  flex-shrink: 0;
  color: currentcolor;
  opacity: 0.7;
}

.model-uploader__rejects > button:hover {
  opacity: 1;
}
</style>
