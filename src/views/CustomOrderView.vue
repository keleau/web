<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowRight, FolderOpened, Picture } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useRoute } from 'vue-router'
import ReferenceUploader from '@/components/custom/ReferenceUploader.vue'
import ModelFileUploader from '@/components/custom/ModelFileUploader.vue'
import UploadModeSwitch from '@/components/custom/UploadModeSwitch.vue'
import ReliefPreview from '@/components/custom/ReliefPreview.vue'
import QstyleCard from '@/components/custom/QstyleCard.vue'
import ModelGenerateDialog from '@/components/custom/ModelGenerateDialog.vue'
import UploadGuideDialog from '@/components/custom/UploadGuideDialog.vue'
import ModelingOverlay from '@/components/custom/ModelingOverlay.vue'
import OrderDialog from '@/components/custom/OrderDialog.vue'
import { isMockMode, submitCustomOrder, uploadModelFile, uploadReferenceImage } from '@/api/custom'
import { useCustomFlow } from '@/composables/useCustomFlow'
import { useModelUpload } from '@/composables/useModelUpload'
import { getProductById } from '@/services/catalog'
import type { ReferenceFile } from '@/types/upload'
import type { OrderDraft, OrderModelFileSummary } from '@/types/order'
import {
  MODEL_ARCHIVE_LABEL,
  MODEL_FILE_FORMAT_LABEL,
  formatModelFileSize,
  getModelFileKind,
} from '@/utils/modelFile'
import { readStorage, STORAGE_KEYS, writeStorage } from '@/utils/storage'

const ModelViewer = defineAsyncComponent(() => import('@/components/store/ModelViewer.vue'))
const LocalModelViewer = defineAsyncComponent(
  () => import('@/components/custom/LocalModelViewer.vue'),
)

const route = useRoute()

/** 定制入口：照片生成 / 自有模型，共用一个页面 */
const mode = ref<'photo' | 'model'>('photo')

/** 上传组件输出的参考图（含上传状态与后端文件 ID） */
const references = ref<ReferenceFile[]>([])
/** 首张参考图的本地预览（独立于上传组件，避免组件收回 ObjectURL 后预览失效） */
const previewSrc = ref('')
const uploaderRef = ref<InstanceType<typeof ReferenceUploader> | null>(null)

const hasUpload = computed(() => references.value.length > 0)
const readyReferences = computed(() =>
  references.value.filter((item) => item.status === 'done' && item.referenceId),
)
const uploadingCount = computed(
  () => references.value.filter((item) => item.status === 'uploading').length,
)
const failedCount = computed(
  () => references.value.filter((item) => item.status === 'error').length,
)
const canSubmitPhoto = computed(
  () =>
    readyReferences.value.length > 0 &&
    uploadingCount.value === 0 &&
    failedCount.value === 0,
)

/* ---------------- 自有模型文件 ---------------- */

const {
  files: modelFiles,
  rejects: modelRejects,
  max: modelMax,
  count: modelCount,
  totalSizeText: modelTotalSize,
  uploadingCount: modelUploadingCount,
  failedCount: modelFailedCount,
  doneCount: modelDoneCount,
  readyIds: modelFileIds,
  previewFile: modelPreviewFile,
  canSubmit: canSubmitModel,
  addFiles: addModelFiles,
  removeItem: removeModelItem,
  retryItem: retryModelItem,
  clearAll: clearModelFiles,
  dismissRejects,
  reset: resetModelUpload,
} = useModelUpload({ uploader: uploadModelFile })

/** 列表第一个文件：用来展示格式 / 大小 / 不可预览说明 */
const modelPrimaryFile = computed(() => modelFiles.value[0] ?? null)

const canSubmit = computed(() =>
  mode.value === 'photo' ? canSubmitPhoto.value : canSubmitModel.value,
)

const pageTitle = computed(() =>
  mode.value === 'photo' ? '上传照片，生成你的 3D 模型' : '上传模型文件，直接进入打印',
)
const pageNote = computed(() =>
  mode.value === 'photo'
    ? '上传参考图后自动生成 Q 版形象，确认效果即可一键出 3D 模型并下单。'
    : '已有 STL / STEP / OBJ / 3MF 文件？上传后由工坊核对结构与壁厚，直接报价打印。',
)

const product = computed(() => {
  const id = route.query.product
  return getProductById(typeof id === 'string' ? id : null)
})

/* ---------------- Q 版 + 3D 流程 ---------------- */

const {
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
} = useCustomFlow({
  references,
  referenceIds: () => readyReferences.value.map((item) => item.referenceId!),
  productId: () => product.value?.id,
  onError: (message) => ElMessage.error(message),
})

/* ---------------- 预览图 ---------------- */

watch(
  () => references.value[0]?.uid,
  () => {
    if (previewSrc.value.startsWith('blob:')) URL.revokeObjectURL(previewSrc.value)
    const first = references.value[0]
    previewSrc.value = first ? URL.createObjectURL(first.file) : ''
  },
)

onBeforeUnmount(() => {
  if (previewSrc.value.startsWith('blob:')) URL.revokeObjectURL(previewSrc.value)
})

/* ---------------- 上传提示 ---------------- */

const guideVisible = ref(!readStorage<boolean>(STORAGE_KEYS.guideSeen, false))

/** 上传说明只属于照片模式：切到自有模型时立即关闭，避免遮挡上传区 */
watch(mode, (value) => {
  if (value === 'model') guideVisible.value = false
})

function markGuideSeen() {
  writeStorage(STORAGE_KEYS.guideSeen, true)
}

function openGuide() {
  guideVisible.value = true
}

function startUpload() {
  void nextTick(() => uploaderRef.value?.openPicker())
}

/* ---------------- 下单 ---------------- */

const dialogVisible = ref(false)
const submitting = ref(false)
const orderId = ref('')
const orderNo = ref('')

/** 下单弹窗需要展示的成功态；orderId 为空时表示尚未成功 */
const orderSuccess = computed(() =>
  orderId.value ? { orderId: orderId.value, orderNo: orderNo.value } : null,
)

/** 下单弹窗里「模型模式」的摘要信息 */
const modelFileSummary = computed<OrderModelFileSummary>(() => ({
  name: modelPrimaryFile.value?.file.name,
  count: modelCount.value,
  totalSize: modelTotalSize.value,
}))

function openDialog() {
  if (mode.value === 'photo') {
    if (!hasUpload.value) {
      ElMessage.warning('请先上传一张参考图')
      return
    }
    if (uploadingCount.value > 0) {
      ElMessage.warning('参考图还在上传，请稍候')
      return
    }
    if (failedCount.value > 0) {
      ElMessage.warning('有参考图上传失败，请重试或移除后再提交')
      return
    }
  } else {
    if (!modelFiles.value.length) {
      ElMessage.warning('请先上传模型文件')
      return
    }
    if (modelUploadingCount.value > 0) {
      ElMessage.warning('模型文件还在上传，请稍候')
      return
    }
    if (modelFailedCount.value > 0) {
      ElMessage.warning('有模型文件上传失败，请重试或移除后再提交')
      return
    }
  }

  orderId.value = ''
  orderNo.value = ''
  dialogVisible.value = true
}

/** 下单弹窗已自行完成表单校验，这里补齐参考图/模型文件状态并调接口 */
async function handleOrderSubmit(draft: OrderDraft) {
  if (!canSubmit.value) {
    ElMessage.warning(
      mode.value === 'photo'
        ? '参考图尚未全部上传成功，请稍后再试'
        : '模型文件尚未全部上传成功，请稍后再试',
    )
    return
  }

  submitting.value = true
  try {
    const result = await submitCustomOrder({
      productId: product.value?.id,
      note: draft.note,
      size: draft.size,
      attachmentIds: draft.attachmentIds,
      uploadMode: mode.value,
      referenceIds:
        mode.value === 'photo' ? readyReferences.value.map((item) => item.referenceId!) : [],
      modelFileIds: mode.value === 'model' ? modelFileIds.value : undefined,
      customer: draft.customer,
    })
    orderId.value = result.orderId
    orderNo.value = result.orderNo
    ElMessage.success('订单已生成')
  } catch {
    // 请求异常已由 axios 拦截器统一提示
  } finally {
    submitting.value = false
  }
}

function handleOrderClosed() {
  if (!orderId.value) return
  orderId.value = ''
  orderNo.value = ''
  resetFlow()
  uploaderRef.value?.reset()
  resetModelUpload()
}
</script>

<template>
  <div class="custom-page">
    <div class="page-section custom-page__head">
      <div>
        <span class="custom-page__eyebrow">Bespoke — 定制</span>
        <h1>{{ pageTitle }}</h1>
      </div>
      <p>{{ pageNote }}</p>
    </div>

    <div class="page-section custom-page__bar">
      <UploadModeSwitch v-model="mode" />
      <span class="custom-page__bar-hint">
        {{
          mode === 'photo'
            ? '照片 → Q 版 → 3D 模型，全程自动'
            : '自带模型文件，工坊核对后直接报价打印'
        }}
      </span>
    </div>

    <div v-if="mode === 'photo'" class="page-section custom-layout">
      <section class="custom-card custom-card--upload">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>01</b>参考图</span>
          <div class="custom-card__head-actions">
            <small>{{ hasUpload ? `已选 ${references.length} 张` : '支持 JPG / PNG / WEBP' }}</small>
            <button class="custom-card__guide" type="button" @click="openGuide">上传说明</button>
          </div>
        </header>

        <ReferenceUploader
          ref="uploaderRef"
          v-model="references"
          :uploader="uploadReferenceImage"
        />

        <p class="custom-card__note">
          第一张参考图会自动生成 Q 版形象，后续几张用于补充细节。
        </p>
      </section>

      <QstyleCard
        class="custom-card--qstyle"
        :has-upload="hasUpload"
        :reference-count="references.length"
        :original-preview="previewSrc"
        :phase="qstylePhase"
        :progress="qstyleProgress"
        :image-url="qstyleImage"
        :error-message="qstyleError"
        :is-local="qstyleLocal"
        :is-busy="qstyleBusy"
        :is-ready="qstyleReady"
        @regenerate="regenerateQstyle"
        @use-local="useLocalQstyle"
        @generate-model="openModelDialog"
      />

      <section class="custom-card custom-card--preview">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>03</b>3D 模型</span>
          <small>
            {{
              modelingBusy
                ? `建模中 ${modelingProgress}%`
                : modelingPhase === 'succeeded'
                  ? modelingModelUrl
                    ? '已生成'
                    : '本地预览'
                  : modelingPhase === 'failed'
                    ? '生成失败'
                    : hasUpload
                      ? '待生成'
                      : '待上传'
            }}
          </small>
        </header>

        <div
          class="custom-preview"
          :class="{ 'has-model': !!previewSrc || !!modelingModelUrl }"
        >
          <template v-if="modelingPhase === 'failed'">
            <div class="custom-preview__state is-error">
              <p>{{ modelingErrorMessage || '建模失败，请稍后重试' }}</p>
              <button class="custom-preview__retry" type="button" @click="retryModeling">
                重试建模
              </button>
            </div>
          </template>

          <ModelViewer
            v-else-if="modelingModelUrl"
            :src="modelingModelUrl"
            :poster="previewSrc"
            :variant="product?.id"
          />

          <ReliefPreview v-else-if="previewSrc" :src="previewSrc" />

          <div v-else-if="!hasUpload" class="custom-preview__empty">
            <span class="custom-preview__empty-icon">
              <el-icon :size="22"><Picture /></el-icon>
            </span>
            <p>上传照片后替换为你的作品</p>
          </div>

          <span v-if="modelingModelUrl" class="custom-preview__tag">3D 模型 · 拖拽查看</span>
          <span v-else-if="previewSrc" class="custom-preview__tag is-muted">
            {{ modelingBusy ? '正在生成 3D 模型…' : '本地浮雕预览' }}
          </span>
        </div>

        <p v-if="product" class="custom-preview__product">基于「{{ product.title }}」定制</p>

        <button
          class="btn btn--primary custom-card__cta"
          type="button"
          :disabled="!canSubmit || modelingBusy"
          @click="openDialog"
        >
          {{ modelingBusy ? '建模中…' : uploadingCount > 0 ? '上传中…' : '生成定制方案' }}
          <el-icon :size="14"><ArrowRight /></el-icon>
        </button>
      </section>
    </div>

    <div v-else class="page-section custom-layout custom-layout--model">
      <section class="custom-card custom-card--model-upload">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>01</b>模型文件</span>
          <div class="custom-card__head-actions">
            <small>{{ modelCount ? `已选 ${modelCount} 个` : MODEL_FILE_FORMAT_LABEL }}</small>
          </div>
        </header>

        <ModelFileUploader
          :files="modelFiles"
          :rejects="modelRejects"
          :max="modelMax"
          :demo="isMockMode"
          @add="addModelFiles"
          @remove="removeModelItem"
          @retry="retryModelItem"
          @clear="clearModelFiles"
          @dismiss-rejects="dismissRejects"
        />

        <ul class="model-notes">
          <li>全彩打印可上传 {{ MODEL_ARCHIVE_LABEL }} 压缩包，工坊统一解压处理。</li>
          <li>壁厚需大于 1.2mm，薄处不低于 0.8mm，否则易碎。</li>
          <li>文件仅用于本次建模与打印，默认 30 天后删除。</li>
        </ul>
      </section>

      <section class="custom-card custom-card--preview custom-card--model-preview">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>02</b>模型预览</span>
          <small>
            {{
              modelPrimaryFile
                ? `${modelPrimaryFile.ext.toUpperCase()} · ${formatModelFileSize(modelPrimaryFile.file.size)}`
                : '待上传'
            }}
          </small>
        </header>

        <div class="custom-preview" :class="{ 'has-model': !!modelPreviewFile }">
          <LocalModelViewer
            v-if="modelPreviewFile"
            :key="modelPreviewFile.uid"
            :file="modelPreviewFile.file"
            :ext="modelPreviewFile.ext"
          />

          <div v-else-if="modelPrimaryFile" class="model-file-card">
            <span class="model-file-card__badge">
              {{ modelPrimaryFile.ext.toUpperCase() }}
            </span>
            <p class="model-file-card__name">{{ modelPrimaryFile.file.name }}</p>
            <span class="model-file-card__size">
              {{ formatModelFileSize(modelPrimaryFile.file.size) }}
            </span>
            <p class="model-file-card__hint">
              {{
                getModelFileKind(modelPrimaryFile.ext) === 'archive'
                  ? '压缩包不参与在线预览，工坊会在下单后解压核对模型与壁厚。'
                  : 'CAD 源文件暂不支持在线预览，提交后由工坊转档并核对壁厚。'
              }}
            </p>
          </div>

          <div v-else class="custom-preview__empty">
            <span class="custom-preview__empty-icon">
              <el-icon :size="22"><FolderOpened /></el-icon>
            </span>
            <p>上传 STL / OBJ / 3MF 后可在此预览</p>
          </div>

          <span v-if="modelPreviewFile" class="custom-preview__tag">模型预览 · 拖拽查看</span>
          <span v-else-if="modelPrimaryFile" class="custom-preview__tag is-muted">
            该格式不支持在线预览
          </span>
        </div>

        <div v-if="modelCount" class="model-summary">
          <span>{{ modelCount }} 个文件</span>
          <i>·</i>
          <span>共 {{ modelTotalSize }}</span>
          <i>·</i>
          <span :class="{ 'is-warn': modelFailedCount > 0 }">
            {{
              modelUploadingCount > 0
                ? `上传中 ${modelUploadingCount} 个`
                : modelFailedCount > 0
                  ? `${modelFailedCount} 个上传失败`
                  : `已上传 ${modelDoneCount} 个`
            }}
          </span>
        </div>

        <p v-if="product" class="custom-preview__product">基于「{{ product.title }}」定制</p>

        <button
          class="btn btn--primary custom-card__cta"
          type="button"
          :disabled="!canSubmit || submitting"
          @click="openDialog"
        >
          {{ modelUploadingCount > 0 ? '上传中…' : '生成定制方案' }}
          <el-icon :size="14"><ArrowRight /></el-icon>
        </button>
      </section>
    </div>

    <ModelGenerateDialog
      v-model="modelDialogVisible"
      :original-preview="previewSrc"
      :qstyle-image="qstyleImage"
      :is-local="qstyleLocal"
      :reference-count="readyReferences.length"
      :product-title="product?.title"
      :submitting="modelRequesting"
      @confirm="confirmModelGenerate"
    />

    <UploadGuideDialog
      v-model="guideVisible"
      @upload="startUpload"
      @closed="markGuideSeen"
    />

    <OrderDialog
      v-model="dialogVisible"
      :mode="mode"
      :product-title="product?.title"
      :preview-src="previewSrc"
      :reference-count="references.length"
      :model-file="modelFileSummary"
      :submitting="submitting"
      :success="orderSuccess"
      @submit="handleOrderSubmit"
      @closed="handleOrderClosed"
    />

    <ModelingOverlay :visible="modelingBusy" :progress="modelingProgress" />
  </div>
</template>

<style scoped>
.custom-page {
  display: flex;
  min-height: calc(100vh - var(--header-height));
  flex-direction: column;
  padding-top: clamp(16px, 2.2vw, 26px);
  padding-bottom: clamp(22px, 3vw, 36px);
}

.custom-page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px 28px;
  margin-bottom: clamp(14px, 1.8vw, 20px);
  padding-bottom: clamp(12px, 1.6vw, 18px);
  border-bottom: 1px solid var(--hairline);
}

.custom-page__eyebrow {
  display: block;
  margin-bottom: 6px;
  color: var(--sand);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.custom-page__head h1 {
  color: var(--text-primary);
  font-size: clamp(22px, 2.6vw, 34px);
  font-weight: 900;
  letter-spacing: -0.04em;
  line-height: 1.1;
}

.custom-page__head p {
  max-width: 42ch;
  color: var(--text-muted);
  font-size: 11.5px;
  line-height: 1.7;
}

.custom-page__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  margin-bottom: clamp(12px, 1.6vw, 18px);
}

.custom-page__bar-hint {
  color: var(--text-dim);
  font-size: 10.5px;
  line-height: 1.6;
}

.custom-layout {
  display: grid;
  gap: clamp(12px, 1.8vw, 20px);
}

.custom-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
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

.custom-card__head-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.custom-card__guide {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 10px;
  text-decoration: underline;
  text-underline-offset: 3px;
  transition: color 0.2s ease;
}

.custom-card__guide:hover {
  color: var(--sand);
}

.custom-card__note {
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.7;
}

/* ---------- 自有模型模式 ---------- */

.model-notes {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
  padding-left: 14px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.7;
  list-style: disc;
}

.model-notes li::marker {
  color: var(--sand);
}

.model-file-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px;
  text-align: center;
}

.model-file-card__badge {
  display: inline-flex;
  height: 34px;
  align-items: center;
  padding: 0 14px;
  border-radius: 5px;
  background: rgba(230, 192, 150, 0.14);
  color: var(--sand);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.model-file-card__name {
  overflow: hidden;
  max-width: min(420px, 88%);
  color: var(--text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-file-card__size {
  color: var(--text-dim);
  font-size: 10px;
}

.model-file-card__hint {
  max-width: 34ch;
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 1.7;
}

.model-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
}

.model-summary i {
  font-style: normal;
  opacity: 0.55;
}

.model-summary .is-warn {
  color: #ff8a8a;
}

.custom-preview__state.is-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 20px;
  color: #ff9f7a;
  font-size: 11.5px;
  line-height: 1.7;
  text-align: center;
}

.custom-preview__retry {
  height: 32px;
  padding: 0 14px;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  font-size: 11px;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.custom-preview__retry:hover {
  border-color: var(--brand-border);
  color: var(--brand-strong);
}

.custom-card__cta {
  width: 100%;
  margin-top: 14px;
}

.custom-card__cta:disabled {
  background: rgba(255, 255, 255, 0.07);
  box-shadow: none;
  color: var(--text-dim);
  cursor: not-allowed;
  transform: none;
}

.custom-preview {
  position: relative;
  display: flex;
  height: clamp(300px, 56vw, 420px);
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: clamp(14px, 2vw, 26px);
  border: 1px solid var(--hairline);
  background:
    radial-gradient(90% 80% at 50% 0%, rgba(255, 255, 255, 0.03), transparent 72%),
    rgba(255, 255, 255, 0.012);
}

.custom-preview.has-model {
  display: block;
  padding: 0;
}

.custom-preview__tag {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.68);
  color: rgba(255, 255, 255, 0.62);
  font-size: 9.5px;
  letter-spacing: 0.04em;
  pointer-events: none;
  backdrop-filter: blur(6px);
}

.custom-preview__tag.is-muted {
  background: rgba(9, 9, 11, 0.55);
  color: rgba(255, 255, 255, 0.42);
}

.custom-preview__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: var(--text-dim);
  font-size: 12px;
  text-align: center;
}

.custom-preview__empty-icon {
  display: inline-flex;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--hairline-strong);
  border-radius: 50%;
  color: var(--text-muted);
}

.custom-preview__product {
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10.5px;
}

/* 平板：参考图 + Q 版并排，3D 通栏 */
@media (min-width: 760px) {
  .custom-layout {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .custom-card--preview {
    grid-column: 1 / -1;
  }

  .custom-layout--model {
    grid-template-columns: minmax(0, 1fr);
  }

  .custom-layout--model .custom-card--preview {
    grid-column: auto;
  }
}

/* 自有模型：上传 + 预览两栏，预览优先 */
@media (min-width: 900px) {
  .custom-layout--model {
    align-items: stretch;
    grid-template-columns: minmax(280px, 0.85fr) minmax(0, 1.4fr);
  }

  .custom-layout--model .custom-card {
    max-height: 760px;
  }

  .custom-layout--model .custom-preview {
    height: auto;
    min-height: 320px;
    flex: 1;
  }
}

/* 桌面：参考图 → Q 版 → 3D 一条线走完 */
@media (min-width: 1180px) {
  .custom-layout {
    flex: 1;
    align-items: stretch;
    grid-template-columns:
      minmax(268px, 0.82fr) minmax(248px, 0.72fr)
      minmax(0, 1.42fr);
  }

  .custom-card--preview {
    grid-column: auto;
  }

  .custom-card {
    max-height: 760px;
  }

  .custom-preview {
    height: auto;
    min-height: 300px;
    flex: 1;
  }
}
</style>
