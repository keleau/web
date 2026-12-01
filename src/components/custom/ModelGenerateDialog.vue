<script setup lang="ts">
/**
 * 3D 生成弹窗
 *
 * Q 版形象出来后自动弹出：确认无误再让后端按 Q 版建模，
 * 弹窗里也留了「3D 模型生成 Key」的输入位。
 */
import { computed, ref, watch } from 'vue'
import { ArrowRight, Key } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { maskKey, useServiceKeys } from '@/utils/serviceKeys'

const props = defineProps<{
  modelValue: boolean
  originalPreview: string
  qstyleImage: string
  isLocal: boolean
  referenceCount: number
  productTitle?: string
  submitting?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm'): void
  (e: 'key-saved'): void
}>()

const { keys, setKey } = useServiceKeys()
const keyDraft = ref(keys.model)
const keyEditing = ref(false)

watch(
  () => keys.model,
  (value) => {
    if (!keyEditing.value) keyDraft.value = value
  },
)

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) keyDraft.value = keys.model
  },
)

const keyConfigured = computed(() => !!keys.model)

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

function saveKey() {
  keyEditing.value = false
  const next = keyDraft.value.trim()
  if (next === keys.model) return
  setKey('model', next)
  ElMessage.success(next ? '已保存 3D 模型生成 Key' : '已清空 3D 模型生成 Key')
  emit('key-saved')
}

function clearKey() {
  keyDraft.value = ''
  saveKey()
}

function onKeyInput() {
  keyEditing.value = true
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="min(540px, 94vw)"
    align-center
    class="custom-dialog model-dialog"
    :close-on-click-modal="false"
  >
    <template #header>
      <div class="model-dialog__head">
        <span class="model-dialog__eyebrow">Step 3 — 3D 建模</span>
        <h2>用 Q 版形象生成 3D 模型</h2>
        <p>确认 Q 版效果后，后端会按这张形象生成可 3D 打印的手办模型。</p>
      </div>
    </template>

    <div class="model-dialog__body">
      <div class="model-pair">
        <figure class="model-pair__item">
          <img :src="originalPreview" alt="参考图" />
          <figcaption>参考图</figcaption>
        </figure>
        <span class="model-pair__arrow" aria-hidden="true">
          <el-icon :size="14"><ArrowRight /></el-icon>
        </span>
        <figure class="model-pair__item is-qstyle">
          <img :src="qstyleImage" alt="Q 版形象" />
          <figcaption>{{ isLocal ? 'Q 版 · 本地预览' : 'Q 版 · AI' }}</figcaption>
        </figure>
      </div>

      <dl class="model-spec">
        <div>
          <dt>模型类型</dt>
          <dd>Q 版手办浮雕</dd>
        </div>
        <div>
          <dt>参考素材</dt>
          <dd>Q 版形象 1 张 · 原图 {{ referenceCount }} 张</dd>
        </div>
        <div>
          <dt>交付格式</dt>
          <dd>.glb · 可旋转预览</dd>
        </div>
        <div v-if="productTitle">
          <dt>关联作品</dt>
          <dd>{{ productTitle }}</dd>
        </div>
      </dl>

      <div class="key-row" :class="{ 'is-on': keyConfigured }">
        <div class="key-row__head">
          <span class="key-row__label">
            <el-icon :size="11"><Key /></el-icon>
            3D 模型生成 Key
          </span>
          <span class="key-row__state">
            {{ keyConfigured ? maskKey(keys.model) : '未配置 · 走后端默认通道' }}
          </span>
        </div>
        <div class="key-row__input">
          <input
            v-model="keyDraft"
            type="text"
            spellcheck="false"
            autocomplete="off"
            placeholder="粘贴 Key，留空则使用后端默认配置"
            @input="onKeyInput"
            @keyup.enter="saveKey"
            @blur="saveKey"
          />
          <button v-if="keyConfigured" type="button" class="key-row__clear" @click="clearKey">
            清空
          </button>
          <button v-else type="button" class="key-row__save" @click="saveKey">保存</button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="model-dialog__footer">
        <button class="btn btn--ghost" type="button" @click="visible = false">
          稍后再说
        </button>
        <button
          class="btn btn--primary"
          type="button"
          :disabled="submitting"
          @click="emit('confirm')"
        >
          {{ submitting ? '提交中…' : '立即生成 3D 模型' }}
          <el-icon :size="13"><ArrowRight /></el-icon>
        </button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.model-dialog__head h2 {
  margin-top: 4px;
  color: var(--text-primary);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.model-dialog__head p {
  margin-top: 6px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.7;
}

.model-dialog__eyebrow {
  color: var(--sand);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.model-dialog__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.model-pair {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.02);
}

.model-pair__item {
  position: relative;
  flex: 1;
  overflow: hidden;
  min-width: 0;
  aspect-ratio: 1 / 1;
  border: 1px solid var(--hairline);
  background: var(--surface-1);
}

.model-pair__item.is-qstyle {
  border-color: var(--brand-border);
}

.model-pair__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.model-pair__item figcaption {
  position: absolute;
  bottom: 5px;
  left: 5px;
  padding: 2px 6px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.72);
  color: rgba(255, 255, 255, 0.78);
  font-size: 8.5px;
  font-weight: 600;
  backdrop-filter: blur(6px);
}

.model-pair__item.is-qstyle figcaption {
  color: var(--brand-strong);
}

.model-pair__arrow {
  flex-shrink: 0;
  color: var(--text-dim);
}

.model-spec {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.model-spec > div {
  padding: 8px 10px;
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.015);
}

.model-spec dt {
  color: var(--text-dim);
  font-size: 9px;
  letter-spacing: 0.04em;
}

.model-spec dd {
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 11px;
}

.model-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.model-dialog__footer .btn {
  height: 40px;
  padding: 0 20px;
  font-size: 12.5px;
}

.model-dialog__footer .btn:disabled {
  box-shadow: none;
  cursor: not-allowed;
  opacity: 0.45;
  transform: none;
}

/* ---------- Key 输入位（与 Q 版卡片同款） ---------- */

.key-row__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.key-row__label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font-size: 10px;
}

.key-row__state {
  color: var(--text-dim);
  font-size: 9.5px;
}

.key-row.is-on .key-row__state {
  color: var(--brand-strong);
}

.key-row__input {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--hairline);
  background: var(--surface-1);
  transition: border-color 0.2s ease;
}

.key-row__input:focus-within {
  border-color: var(--brand-border);
}

.key-row__input input {
  width: 100%;
  min-width: 0;
  height: 32px;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 10.5px;
}

.key-row__input input::placeholder {
  color: var(--text-dim);
}

.key-row__save,
.key-row__clear {
  flex-shrink: 0;
  padding: 2px 6px;
  color: var(--text-muted);
  font-size: 9.5px;
}

.key-row__save:hover,
.key-row__clear:hover {
  color: var(--brand-strong);
}

@media (max-width: 520px) {
  .model-spec {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
