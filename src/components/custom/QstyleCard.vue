<script setup lang="ts">
/**
 * Q 版形象卡片
 *
 * 位置在「参考图」和「3D 模型」之间，把上传 → Q 版 → 3D 的链路摆在一条视线上。
 * 只负责展示与交互；任务状态由 useQstyleTask 管理，服务 Key 在 config/serviceKeys.ts 里配置。
 */
import { computed } from 'vue'
import { ArrowRight, MagicStick, RefreshRight } from '@element-plus/icons-vue'
import type { QstylePhase } from '@/composables/useQstyleTask'

const props = defineProps<{
  hasUpload: boolean
  referenceCount: number
  originalPreview: string
  phase: QstylePhase
  progress: number
  imageUrl: string
  errorMessage: string
  isLocal: boolean
  isBusy: boolean
  isReady: boolean
}>()

const emit = defineEmits<{
  (e: 'regenerate'): void
  (e: 'use-local'): void
  (e: 'generate-model'): void
}>()

const statusText = computed(() => {
  if (!props.hasUpload) return '待上传'
  if (props.phase === 'queued') return '排队中'
  if (props.phase === 'processing') return `${props.progress}%`
  if (props.phase === 'succeeded') return 'AI 生成'
  if (props.phase === 'local') return '本地预览'
  if (props.phase === 'failed') return '生成失败'
  return '待生成'
})
</script>

<template>
  <section class="custom-card qstyle-card">
    <header class="custom-card__head">
      <span class="custom-card__title"><b>02</b>Q 版形象</span>
      <small>{{ statusText }}</small>
    </header>

    <div
      class="qstyle-stage"
      :class="{
        'is-filled': isReady,
        'is-busy': isBusy,
        'is-error': phase === 'failed',
      }"
    >
      <template v-if="!hasUpload">
        <div class="qstyle-stage__empty">
          <span class="qstyle-stage__icon">
            <el-icon :size="20"><MagicStick /></el-icon>
          </span>
          <p>上传照片后自动生成 Q 版形象</p>
          <small>默认取第一张参考图</small>
        </div>
      </template>

      <template v-else>
        <div v-if="isReady && imageUrl" class="qstyle-stage__media">
          <img class="qstyle-stage__image" :src="imageUrl" alt="Q 版形象" />
          <figure v-if="originalPreview" class="qstyle-stage__origin">
            <img :src="originalPreview" alt="原图" />
            <figcaption>原图</figcaption>
          </figure>
        </div>

        <div v-if="isBusy" class="qstyle-stage__busy">
          <span class="qstyle-stage__spinner" aria-hidden="true"></span>
          <p>正在把照片捏成 Q 版…</p>
          <div class="qstyle-stage__bar">
            <i :style="{ width: `${Math.max(6, progress)}%` }"></i>
          </div>
          <span class="qstyle-stage__percent">{{ progress }}%</span>
        </div>

        <span v-if="isReady" class="qstyle-stage__badge" :class="isLocal ? 'is-local' : 'is-ai'">
          {{ isLocal ? '本地预览 · 未接 AI' : 'AI · Q 版' }}
        </span>

        <div v-if="phase === 'failed'" class="qstyle-stage__error">
          <p>{{ errorMessage || 'Q 版化失败，请重试' }}</p>
          <div class="qstyle-stage__error-actions">
            <button type="button" @click="emit('regenerate')">重试</button>
            <button type="button" class="is-strong" @click="emit('use-local')">
              用本地预览
            </button>
          </div>
        </div>
      </template>
    </div>

    <div class="qstyle-meta">
      <p v-if="!isLocal && isReady">已按 Q 版比例重塑五官，可直接做成手办模型。</p>
      <p v-else-if="isLocal">本地风格化预览，接入 Q 版化服务后自动切换为 AI 生成。</p>
      <p v-else-if="hasUpload">参考图 {{ referenceCount }} 张，Q 版取第一张。</p>
      <p v-else>一张正面照就能起版，背景越干净越好。</p>
    </div>

    <dl class="qstyle-spec">
      <div>
        <dt>风格</dt>
        <dd>Q 版手办 · 2.5 头身</dd>
      </div>
      <div>
        <dt>裁切</dt>
        <dd>1:1 中心裁切</dd>
      </div>
      <div>
        <dt>输出</dt>
        <dd>{{ isReady ? '1024 × 1024' : '—' }}</dd>
      </div>
    </dl>

    <div class="qstyle-actions">
      <button
        class="qstyle-actions__ghost"
        type="button"
        :disabled="!hasUpload || isBusy"
        @click="emit('regenerate')"
      >
        <el-icon :size="12"><RefreshRight /></el-icon>
        {{ isReady ? '重新生成' : '生成 Q 版' }}
      </button>
      <button
        class="btn btn--primary qstyle-actions__primary"
        type="button"
        :disabled="!isReady"
        @click="emit('generate-model')"
      >
        生成 3D 模型
        <el-icon :size="13"><ArrowRight /></el-icon>
      </button>
    </div>

    <p class="qstyle-foot">参考图仅用于本次建模与制作，默认 30 天后删除。</p>
  </section>
</template>

<style scoped>
/* 卡片内自带标题样式：父组件的 scoped 样式穿不进子组件内部 */
.qstyle-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 0;
  padding: clamp(14px, 1.8vw, 20px);
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.015);
}

.custom-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.custom-card__head small {
  color: var(--text-dim);
  font-size: 10px;
  font-weight: 400;
}

.custom-card__title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.custom-card__title b {
  color: var(--sand);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.qstyle-stage {
  position: relative;
  display: flex;
  overflow: hidden;
  flex: none;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1 / 1;
  border: 1px dashed var(--hairline-strong);
  background:
    radial-gradient(60% 90% at 50% 0%, rgba(2, 155, 254, 0.06), transparent 72%),
    rgba(255, 255, 255, 0.015);
}

.qstyle-stage.is-filled {
  border-style: solid;
  border-color: var(--hairline);
  background: var(--surface-1);
}

.qstyle-stage.is-error {
  border-color: rgba(255, 138, 138, 0.32);
}

.qstyle-stage__media {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.qstyle-stage__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.qstyle-stage__origin {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 52px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: var(--surface-1);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
}

.qstyle-stage__origin img {
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: cover;
}

.qstyle-stage__origin figcaption {
  padding: 1px 0;
  background: rgba(9, 9, 11, 0.82);
  color: rgba(255, 255, 255, 0.6);
  font-size: 8px;
  letter-spacing: 0.04em;
  text-align: center;
}

.qstyle-stage__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 16px;
  color: var(--text-dim);
  font-size: 11.5px;
  text-align: center;
}

.qstyle-stage__empty small {
  color: var(--text-dim);
  font-size: 9.5px;
  opacity: 0.7;
}

.qstyle-stage__icon {
  display: inline-flex;
  width: 42px;
  height: 42px;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
  border: 1px dashed var(--hairline-strong);
  border-radius: 50%;
  color: var(--text-muted);
}

.qstyle-stage__busy {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: rgba(9, 9, 11, 0.82);
  color: var(--text-secondary);
  font-size: 11px;
  text-align: center;
  backdrop-filter: blur(2px);
}

.qstyle-stage__spinner {
  width: 26px;
  height: 26px;
  border: 1.5px solid rgba(255, 255, 255, 0.14);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: qstyle-spin 0.8s linear infinite;
}

@keyframes qstyle-spin {
  to {
    transform: rotate(360deg);
  }
}

.qstyle-stage__bar {
  width: 62%;
  height: 2px;
  overflow: hidden;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.12);
}

.qstyle-stage__bar i {
  display: block;
  height: 100%;
  background: var(--brand);
  transition: width 0.25s ease;
}

.qstyle-stage__percent {
  color: var(--text-dim);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}

.qstyle-stage__badge {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  backdrop-filter: blur(6px);
}

.qstyle-stage__badge.is-ai {
  background: rgba(2, 155, 254, 0.22);
  color: var(--brand-strong);
}

.qstyle-stage__badge.is-local {
  background: rgba(9, 9, 11, 0.72);
  color: rgba(255, 255, 255, 0.62);
}

.qstyle-stage__error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 18px;
  background: rgba(9, 9, 11, 0.88);
  color: #ffb4a2;
  font-size: 10.5px;
  line-height: 1.6;
  text-align: center;
  backdrop-filter: blur(4px);
}

.qstyle-stage__error-actions {
  display: flex;
  gap: 8px;
}

.qstyle-stage__error-actions button {
  padding: 3px 10px;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  font-size: 10px;
}

.qstyle-stage__error-actions button.is-strong {
  border-color: var(--brand-border);
  color: var(--brand-strong);
}

.qstyle-meta {
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.7;
}

.qstyle-spec {
  display: flex;
  flex-direction: column;
  margin-top: 10px;
  border-top: 1px solid var(--hairline);
}

.qstyle-spec > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid var(--hairline);
}

.qstyle-spec dt {
  color: var(--text-dim);
  font-size: 9.5px;
  letter-spacing: 0.04em;
}

.qstyle-spec dd {
  color: var(--text-muted);
  font-size: 10px;
}

.qstyle-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.qstyle-actions__ghost {
  display: inline-flex;
  height: 40px;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  padding: 0 14px;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  font-size: 11.5px;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.qstyle-actions__ghost:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.4);
  color: var(--text-primary);
}

.qstyle-actions__ghost:disabled {
  color: var(--text-dim);
  cursor: not-allowed;
  opacity: 0.6;
}

.qstyle-actions__primary {
  height: 40px;
  flex: 1;
  padding: 0 16px;
  font-size: 12px;
}

.qstyle-actions__primary:disabled {
  background: rgba(255, 255, 255, 0.07);
  box-shadow: none;
  color: var(--text-dim);
  cursor: not-allowed;
  transform: none;
}

.qstyle-foot {
  margin-top: auto;
  padding-top: 12px;
  color: var(--text-dim);
  font-size: 9.5px;
  line-height: 1.6;
}
</style>
