<script setup lang="ts">
/**
 * 定制页「上传说明」弹窗（仅照片模式）。
 * 纯受控弹窗：可见性由父级 v-model 控制，关闭与「去上传」由事件回传。
 */
import { computed } from 'vue'
import { ArrowRight } from '@element-plus/icons-vue'

const GUIDE_PHOTO = '/images/custom/reference-photo.jpg'
const GUIDE_MODEL = '/images/custom/reference-model.jpg'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'upload'): void
  (e: 'closed'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

function goUpload() {
  visible.value = false
  emit('upload')
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="min(560px, 92vw)"
    align-center
    class="custom-dialog guide-dialog"
    @closed="emit('closed')"
  >
    <template #header>
      <div class="custom-dialog__head">
        <span class="custom-dialog__eyebrow">Bespoke — 提示</span>
        <h2>上传参考图片</h2>
      </div>
    </template>

    <div class="guide">
      <div class="guide__upload">
        <span class="guide__formats" aria-hidden="true">
          <i>PNG</i>
          <i>JPG</i>
          <i>WebP</i>
          <b>＋</b>
        </span>
        <p>拖拽图片或点击此处选择图片</p>
        <small>支持 JPG / PNG / WEBP，单张不超过 10MB</small>
      </div>

      <div class="guide__example">
        <div class="guide__pair">
          <figure>
            <img :src="GUIDE_PHOTO" alt="参考照片示例" />
            <figcaption>参考照片</figcaption>
          </figure>
          <span class="guide__arrow" aria-hidden="true">→</span>
          <figure>
            <img :src="GUIDE_MODEL" alt="生成模型示例" />
            <figcaption>生成模型</figcaption>
          </figure>
        </div>
        <p>需要上传你的特征参考图片，才可生成对应模型。</p>
      </div>
    </div>

    <template #footer>
      <div class="custom-dialog__footer">
        <button class="btn btn--ghost" type="button" @click="visible = false">知道了</button>
        <button class="btn btn--primary" type="button" @click="goUpload">
          去上传
          <el-icon :size="14"><ArrowRight /></el-icon>
        </button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.guide {
  display: grid;
  gap: 12px;
}

.guide__upload {
  display: flex;
  min-height: 180px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px;
  border: 1px dashed var(--hairline-strong);
  text-align: center;
}

.guide__formats {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  transform: rotate(-4deg);
}

.guide__formats i {
  position: relative;
  display: inline-flex;
  width: 30px;
  height: 37px;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: linear-gradient(150deg, #3b3b42, #26262c);
  color: rgba(255, 255, 255, 0.7);
  font-size: 8px;
  font-style: normal;
  font-weight: 700;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.28);
}

.guide__formats i:nth-child(1) {
  transform: rotate(-8deg) translateY(2px);
}

.guide__formats i:nth-child(2) {
  transform: translateY(-3px);
}

.guide__formats i:nth-child(3) {
  transform: rotate(8deg) translateY(2px);
}

.guide__formats b {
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
  font-weight: 400;
}

.guide__upload p {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.guide__upload small {
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.6;
}

.guide__example {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--hairline);
  background: var(--surface-1);
}

.guide__pair {
  display: flex;
  align-items: center;
  gap: 8px;
}

.guide__pair figure {
  position: relative;
  flex: 1;
  overflow: hidden;
  min-width: 0;
  aspect-ratio: 1 / 1;
  border: 1px solid var(--hairline);
  border-radius: 6px;
  background: #ece7dc;
}

.guide__pair img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.guide__pair figcaption {
  position: absolute;
  top: 5px;
  left: 5px;
  padding: 2px 6px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.72);
  color: rgba(255, 255, 255, 0.82);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  backdrop-filter: blur(6px);
}

.guide__arrow {
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 14px;
}

.guide__example p {
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 1.65;
}

@media (min-width: 560px) {
  .guide {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  }
}
</style>
