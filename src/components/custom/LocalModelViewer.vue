<script setup lang="ts">
/**
 * 本地模型预览（不上传、不做服务端转档）
 *
 * - STL / OBJ / 3MF 直接用 three.js 解析本地 File
 * - 渲染内核复用 ThreeStage（与商品 3D 预览同一套相机 / 光照 / 释放逻辑）
 * - STEP / STP / MATPART / 压缩包不在浏览器解析，由上层展示「需转档」说明
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import ThreeStage from '@/components/common/ThreeStage.vue'

const props = defineProps<{
  file: File
  ext: string
}>()

const emit = defineEmits<{
  (e: 'ready'): void
  (e: 'error', message: string): void
}>()

const stage = ref<InstanceType<typeof ThreeStage> | null>(null)
const phase = ref<'loading' | 'ready' | 'error'>('loading')
const errorText = ref('')

let disposed = false
let loadToken = 0

function createMaterial(map?: Texture | null) {
  return new MeshStandardMaterial({
    color: map ? 0xffffff : 0xdcc7a8,
    map: map ?? null,
    roughness: 0.52,
    metalness: 0.16,
    side: DoubleSide,
  })
}

function applyMaterial(object: Object3D) {
  object.traverse((child) => {
    const mesh = child as Mesh
    if (!mesh.isMesh) return
    const source = mesh.material as Material & { map?: Texture | null }
    mesh.material = createMaterial(source?.map)
  })
}

async function buildObject(file: File, ext: string): Promise<Object3D> {
  if (ext === 'stl') {
    const geometry = new STLLoader().parse(await file.arrayBuffer())
    geometry.computeVertexNormals()
    return new Mesh(geometry, createMaterial())
  }

  if (ext === 'obj') {
    const group = new OBJLoader().parse(await file.text())
    applyMaterial(group)
    return group
  }

  if (ext === '3mf') {
    const group = new ThreeMFLoader().parse(await file.arrayBuffer())
    return group
  }

  throw new Error(`暂不支持在浏览器预览 .${ext} 文件`)
}

async function boot() {
  const token = ++loadToken
  stage.value?.clearObject()
  phase.value = 'loading'
  errorText.value = ''

  try {
    const object = await buildObject(props.file, props.ext)
    if (disposed || token !== loadToken) return
    if (!stage.value?.setObject(object)) throw new Error('预览器初始化失败，请刷新页面重试')
    phase.value = 'ready'
    emit('ready')
  } catch (error) {
    if (disposed || token !== loadToken) return
    phase.value = 'error'
    errorText.value =
      error instanceof Error ? error.message : '模型解析失败，文件可能已损坏'
    emit('error', errorText.value)
  }
}

onMounted(() => {
  void boot()
})

watch(
  () => [props.file, props.ext],
  () => {
    void boot()
  },
)

onBeforeUnmount(() => {
  disposed = true
  loadToken += 1
  stage.value?.clearObject()
})
</script>

<template>
  <div class="local-model" :class="`is-${phase}`">
    <ThreeStage ref="stage" @error="(message) => emit('error', message)" />

    <div v-if="phase !== 'ready'" class="local-model__state">
      <template v-if="phase === 'loading'">
        <span class="local-model__spinner" aria-hidden="true"></span>
        <span>正在解析本地模型…</span>
      </template>
      <span v-else class="local-model__error">{{ errorText }}</span>
    </div>

    <span v-if="phase === 'ready'" class="local-model__hint">拖拽旋转 · 滚轮缩放</span>
  </div>
</template>

<style scoped>
.local-model {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background:
    radial-gradient(120% 90% at 50% 18%, #1e2430 0%, #101116 58%, #0a0a0d 100%);
  cursor: grab;
}

.local-model:active {
  cursor: grabbing;
}

.local-model__state {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 20px;
  color: rgba(255, 255, 255, 0.45);
  font-size: 10.5px;
  letter-spacing: 0.04em;
  pointer-events: none;
}

.local-model__spinner {
  width: 26px;
  height: 26px;
  border: 2px solid rgba(255, 255, 255, 0.12);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: local-model-spin 0.8s linear infinite;
}

@keyframes local-model-spin {
  to {
    transform: rotate(360deg);
  }
}

.local-model__error {
  max-width: 78%;
  padding: 8px 14px;
  border-radius: 10px;
  background: rgba(9, 9, 11, 0.62);
  color: rgba(255, 160, 120, 0.85);
  line-height: 1.7;
  text-align: center;
}

.local-model__hint {
  position: absolute;
  right: 12px;
  bottom: 10px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.55);
  color: rgba(255, 255, 255, 0.45);
  font-size: 9.5px;
  letter-spacing: 0.06em;
  pointer-events: none;
  backdrop-filter: blur(6px);
}
</style>
