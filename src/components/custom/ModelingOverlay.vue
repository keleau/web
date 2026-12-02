<script setup lang="ts">
/** 3D 建模等待遮罩：展示进度条与提示文案，由页面控制显示/隐藏与进度。 */
defineProps<{
  visible: boolean
  /** 0–100 */
  progress: number
}>()
</script>

<template>
  <Transition name="modeling">
    <div v-if="visible" class="modeling" role="status" aria-live="polite" aria-busy="true">
      <div class="modeling__panel">
        <span class="modeling__spinner" aria-hidden="true"></span>
        <h2>正在生成 3D 模型</h2>
        <p>正在分析参考图并构建浮雕模型</p>
        <div class="modeling__bar">
          <i :style="{ width: `${progress}%` }"></i>
        </div>
        <span class="modeling__percent">{{ progress }}%</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.modeling {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(5, 5, 8, 0.8);
  backdrop-filter: blur(10px);
}

.modeling__panel {
  display: flex;
  width: min(360px, 88vw);
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 30px 28px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: #101013;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55);
  text-align: center;
}

.modeling__spinner {
  width: 36px;
  height: 36px;
  border: 2px solid rgba(255, 255, 255, 0.12);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: modeling-spin 0.8s linear infinite;
}

@keyframes modeling-spin {
  to {
    transform: rotate(360deg);
  }
}

.modeling__panel h2 {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.modeling__panel p {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.6;
}

.modeling__bar {
  width: 100%;
  height: 3px;
  margin-top: 8px;
  overflow: hidden;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.1);
}

.modeling__bar i {
  display: block;
  height: 100%;
  background: var(--brand);
  transition: width 0.2s ease;
}

.modeling__percent {
  color: var(--text-dim);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}

.modeling-enter-active,
.modeling-leave-active {
  transition: opacity 0.25s ease;
}

.modeling-enter-from,
.modeling-leave-to {
  opacity: 0;
}
</style>
