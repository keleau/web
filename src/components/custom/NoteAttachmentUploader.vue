<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Close, Plus, RefreshRight } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { ReferenceFile, ReferenceUploader as UploaderFn } from '@/types/upload'

/**
 * 下单备注附件上传（紧凑版）
 * - v-model 输出 ReferenceFile[]，父级只负责读取 referenceId
 * - 上传函数由父级注入（与参考图共用同一上传通道）
 * - ObjectURL 生命周期由本组件回收
 */
const props = withDefaults(
  defineProps<{
    modelValue?: ReferenceFile[]
    /** 最多张数 */
    max?: number
    /** 单张大小上限（MB） */
    maxSize?: number
    uploader?: UploaderFn
  }>(),
  {
    modelValue: () => [],
    max: 3,
    maxSize: 10,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', files: ReferenceFile[]): void
}>()

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']

const items = ref<ReferenceFile[]>([])
const inputRef = ref<HTMLInputElement | null>(null)

let lastEmitted: ReferenceFile[] | null = null

const isFull = computed(() => items.value.length >= props.max)

function createUid() {
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function isAllowedFile(file: File) {
  if (file.type) return ALLOWED_TYPES.includes(file.type)
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return ALLOWED_EXTENSIONS.includes(ext)
}

function emitFiles() {
  const snapshot = [...items.value]
  lastEmitted = snapshot
  emit('update:modelValue', snapshot)
}

function revokePreview(item: ReferenceFile) {
  if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl)
}

function hasItem(item: ReferenceFile) {
  return items.value.some((current) => current.uid === item.uid)
}

watch(
  () => props.modelValue,
  (next) => {
    if (next === lastEmitted) return
    if (!next.length) {
      items.value.forEach(revokePreview)
      items.value = []
    }
  },
)

function openPicker() {
  if (isFull.value) {
    ElMessage.warning(`最多上传 ${props.max} 张图片`)
    return
  }
  inputRef.value?.click()
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files?.length) addFiles(target.files)
  target.value = ''
}

function addFiles(input: FileList | File[]) {
  const room = props.max - items.value.length
  if (room <= 0) {
    ElMessage.warning(`最多上传 ${props.max} 张图片`)
    return
  }

  const accepted: File[] = []
  for (const file of Array.from(input)) {
    if (!isAllowedFile(file)) {
      ElMessage.warning(`「${file.name}」不是支持的图片格式`)
      continue
    }
    if (file.size > props.maxSize * 1024 * 1024) {
      ElMessage.warning(`「${file.name}」超过 ${props.maxSize}MB`)
      continue
    }
    if (accepted.length >= room) {
      ElMessage.warning(`最多上传 ${props.max} 张图片`)
      break
    }
    accepted.push(file)
  }

  for (const file of accepted) {
    const item = reactive<ReferenceFile>({
      uid: createUid(),
      file,
      previewUrl: URL.createObjectURL(file),
      status: 'local',
      progress: 0,
    })
    items.value.push(item)
    void uploadItem(item)
  }

  if (accepted.length) emitFiles()
}

async function uploadItem(item: ReferenceFile) {
  const uploader = props.uploader
  if (!uploader || item.status === 'uploading') return

  item.status = 'uploading'
  item.progress = 0
  item.errorMessage = ''

  try {
    const result = await uploader(item.file, (percent) => {
      if (!hasItem(item)) return
      item.progress = Math.min(100, Math.max(0, Math.round(percent)))
    })

    if (!hasItem(item)) return

    item.referenceId = result.id
    item.remoteUrl = result.url
    item.status = 'done'
    item.progress = 100
    emitFiles()
  } catch (error) {
    if (!hasItem(item)) return
    item.status = 'error'
    item.progress = 0
    item.errorMessage = error instanceof Error ? error.message : '上传失败'
    emitFiles()
    ElMessage.error(`「${item.file.name}」上传失败，点击图片可重试`)
  }
}

function removeItem(item: ReferenceFile) {
  items.value = items.value.filter((current) => current.uid !== item.uid)
  revokePreview(item)
  emitFiles()
}

function retryItem(item: ReferenceFile) {
  if (item.status !== 'error') return
  void uploadItem(item)
}

function reset() {
  items.value.forEach(revokePreview)
  items.value = []
  emitFiles()
}

onBeforeUnmount(() => {
  items.value.forEach(revokePreview)
})

defineExpose({ reset })
</script>

<template>
  <div class="note-upload">
    <input
      ref="inputRef"
      class="note-upload__input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple
      @change="onInputChange"
    />

    <ul class="note-upload__list">
      <li v-for="item in items" :key="item.uid" class="note-upload__item">
        <img :src="item.previewUrl" :alt="item.file.name" />

        <span v-if="item.status === 'uploading'" class="note-upload__mask">
          {{ item.progress }}%
        </span>

        <button
          v-else-if="item.status === 'error'"
          class="note-upload__mask is-error"
          type="button"
          title="上传失败，点击重试"
          @click="retryItem(item)"
        >
          <el-icon :size="13"><RefreshRight /></el-icon>
        </button>

        <button
          class="note-upload__remove"
          type="button"
          aria-label="移除图片"
          @click="removeItem(item)"
        >
          <el-icon :size="10"><Close /></el-icon>
        </button>
      </li>

      <li v-if="!isFull">
        <button class="note-upload__add" type="button" @click="openPicker">
          <el-icon :size="14"><Plus /></el-icon>
          <span>图片</span>
        </button>
      </li>
    </ul>

    <p class="note-upload__hint">
      可附版式、配色或细节参考图 · 最多 {{ max }} 张 · 单张 ≤ {{ maxSize }}MB
    </p>
  </div>
</template>

<style scoped>
.note-upload__input {
  display: none;
}

.note-upload__list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.note-upload__item {
  position: relative;
  width: 54px;
  height: 54px;
  overflow: hidden;
  border: 1px solid var(--hairline);
  border-radius: 6px;
  background: var(--surface-1);
}

.note-upload__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.note-upload__mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: rgba(6, 6, 9, 0.62);
  color: rgba(255, 255, 255, 0.78);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.note-upload__mask.is-error {
  background: rgba(120, 22, 22, 0.72);
  color: #ffd6d6;
  cursor: pointer;
}

.note-upload__remove {
  position: absolute;
  top: 2px;
  right: 2px;
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(6, 6, 9, 0.72);
  color: rgba(255, 255, 255, 0.82);
  opacity: 0;
  transition: opacity 0.18s ease;
}

.note-upload__item:hover .note-upload__remove,
.note-upload__remove:focus-visible {
  opacity: 1;
}

.note-upload__add {
  display: flex;
  width: 54px;
  height: 54px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 1px dashed var(--hairline-strong);
  border-radius: 6px;
  color: var(--text-muted);
  font-size: 9.5px;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.note-upload__add:hover {
  border-color: var(--brand-border);
  color: var(--brand-strong);
}

.note-upload__hint {
  margin-top: 7px;
  color: var(--text-dim);
  font-size: 9.5px;
  line-height: 1.6;
}
</style>
