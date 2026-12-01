<script setup lang="ts">
/** 定制页入口切换：照片生成 / 自有模型上传 */
import { Box, Picture } from '@element-plus/icons-vue'

type UploadMode = 'photo' | 'model'

defineProps<{
  modelValue: UploadMode
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: UploadMode): void
}>()

const options = [
  {
    value: 'photo' as const,
    label: '照片生成',
    note: '一张照片生成 3D 模型',
    icon: Picture,
  },
  {
    value: 'model' as const,
    label: '上传模型',
    note: '已有 STL / STEP 直接下单',
    icon: Box,
  },
]
</script>

<template>
  <div class="mode-switch" role="tablist" aria-label="定制方式">
    <button
      v-for="option in options"
      :key="option.value"
      class="mode-switch__item"
      :class="{ 'is-active': modelValue === option.value }"
      type="button"
      role="tab"
      :aria-selected="modelValue === option.value"
      @click="emit('update:modelValue', option.value)"
    >
      <el-icon :size="14"><component :is="option.icon" /></el-icon>
      <span class="mode-switch__label">{{ option.label }}</span>
      <small>{{ option.note }}</small>
    </button>
  </div>
</template>

<style scoped>
.mode-switch {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, 0.02);
}

.mode-switch__item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 16px;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.mode-switch__item small {
  color: var(--text-dim);
  font-size: 9.5px;
  font-weight: 400;
  letter-spacing: 0.01em;
}

.mode-switch__item:hover {
  color: var(--text-primary);
}

.mode-switch__item.is-active {
  border-color: var(--brand-border);
  background: var(--brand-soft);
  color: var(--text-primary);
}

.mode-switch__item.is-active small {
  color: rgba(191, 230, 255, 0.72);
}

@media (max-width: 639px) {
  .mode-switch {
    width: 100%;
  }

  .mode-switch__item {
    flex: 1;
    justify-content: center;
    padding: 8px 10px;
  }

  .mode-switch__item small {
    display: none;
  }
}
</style>
